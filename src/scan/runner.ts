import {
  getState,
  pushSnapshot,
  saveActiveScan,
  updateState,
} from "../shared/storage";
import type { ActiveScan, CollectedList, ScanKind, SourcePerson } from "../shared/types";
import { latestSnapshot, markNewMatches } from "./diff";
import { withKeepAlive } from "./keep-alive";
import { mergePeople, resolveDevtoToX } from "./match-devto";
import { matchXPerson } from "./match-x";
import { collectDevtoPeople, collectXPeople } from "./tabs";

const PARTIAL_LIST = "A source list was too long to read in full, so some people may be missing.";
const UNKNOWN_FOLLOWS =
  "Your full X following list could not be read, so some follow statuses are unknown.";

let running = false;
let cancelRequested = false;

export async function requestCancel(): Promise<void> {
  cancelRequested = true;
  if (running) {
    return;
  }
  // The service worker restarted since the scan began, so no loop will see the flag.
  await updateState((state) =>
    state.activeScan && isBusy(state.activeScan)
      ? { ...state, activeScan: cancelled(state.activeScan) }
      : state,
  );
}

export async function startScan(kind: ScanKind): Promise<void> {
  const now = new Date().toISOString();
  const scan: ActiveScan = {
    id: crypto.randomUUID(),
    kind,
    status: "collecting",
    startedAt: now,
    updatedAt: now,
    sourcePeople: [],
    cursor: 0,
    matches: [],
    collisions: [],
    progress: {
      phase: "collecting",
      current: 0,
      total: 0,
      message: "Collecting source lists…",
    },
    error: null,
    xFollowingHandles: [],
    xFollowingComplete: false,
    warning: null,
  };
  await exclusively(async () => {
    cancelRequested = false;
    await saveActiveScan(scan);
    await runScan(scan);
  });
}

export async function resumeScan(): Promise<void> {
  await exclusively(async () => {
    cancelRequested = false;
    const { activeScan } = await getState();
    if (activeScan && activeScan.status !== "completed") {
      await runScan(activeScan);
    }
  });
}

/** Runs on every service worker start, to pick up a scan the last worker left behind. */
export async function recoverScan(): Promise<void> {
  // Look before taking the lock, or a Scan click that wakes the worker would be dropped.
  const { activeScan } = await getState();
  if (!activeScan || !isBusy(activeScan)) {
    return;
  }
  await exclusively(async () => {
    if (activeScan.sourcePeople.length > 0) {
      await runScan(activeScan);
      return;
    }
    // Collecting again takes over the user's tabs, so leave that for them to start.
    await saveActiveScan({
      ...activeScan,
      status: "error",
      error: "Reading the source list was interrupted. Resume to try again.",
      updatedAt: new Date().toISOString(),
    });
  });
}

async function exclusively(task: () => Promise<void>): Promise<void> {
  if (running) {
    return;
  }
  running = true;
  try {
    await withKeepAlive(task);
  } finally {
    running = false;
  }
}

function isBusy(scan: ActiveScan): boolean {
  return scan.status === "collecting" || scan.status === "running";
}

function cancelled(scan: ActiveScan): ActiveScan {
  return {
    ...scan,
    status: "cancelled",
    progress: { ...scan.progress, message: "Scan cancelled. Resume to continue." },
    updatedAt: new Date().toISOString(),
  };
}

async function runScan(initial: ActiveScan): Promise<void> {
  let scan: ActiveScan = { ...initial, error: null };
  try {
    if (scan.sourcePeople.length === 0) {
      scan = { ...scan, status: "collecting" };
      await saveActiveScan(scan);
      scan = await collectSources(scan);
    }

    scan = {
      ...scan,
      status: "running",
      progress: {
        phase: "matching",
        current: scan.cursor,
        total: scan.sourcePeople.length,
        message: `Matching ${scan.cursor}/${scan.sourcePeople.length}`,
      },
      updatedAt: new Date().toISOString(),
    };
    await saveActiveScan(scan);

    const following = {
      handles: new Set(scan.xFollowingHandles),
      complete: scan.xFollowingComplete ?? false,
    };

    for (let index = scan.cursor; index < scan.sourcePeople.length; index += 1) {
      if (cancelRequested) {
        await saveActiveScan(cancelled(scan));
        return;
      }

      const person: SourcePerson | undefined = scan.sourcePeople[index];
      if (!person) {
        continue;
      }

      if (scan.kind === "x-to-dev") {
        const state = await getState();
        const result = await matchXPerson(person, state.settings.platforms);
        if (result.match) {
          scan.matches.push(result.match);
        }
        if (result.collision) {
          scan.collisions.push(result.collision);
        }
      } else {
        const resolved = await resolveDevtoToX(person, following);
        if (resolved.xHandle) {
          scan.matches.push(resolved);
        } else {
          scan.collisions.push(resolved);
        }
      }

      scan = {
        ...scan,
        cursor: index + 1,
        progress: {
          phase: "matching",
          current: index + 1,
          total: scan.sourcePeople.length,
          message: `Matching ${index + 1}/${scan.sourcePeople.length}: ${person.handle}`,
        },
        updatedAt: new Date().toISOString(),
      };
      await saveActiveScan(scan);
    }

    const state = await getState();
    const previous = latestSnapshot(state.snapshots, scan.kind);
    const matches = markNewMatches(scan.kind, scan.matches, previous);
    const snapshot = {
      id: scan.id,
      kind: scan.kind,
      createdAt: new Date().toISOString(),
      sourceCount: scan.sourcePeople.length,
      matches,
      collisions: scan.collisions,
      warning: scan.warning ?? null,
    };
    await pushSnapshot(snapshot);
    await saveActiveScan({
      ...scan,
      status: "completed",
      matches,
      progress: {
        phase: "done",
        current: scan.sourcePeople.length,
        total: scan.sourcePeople.length,
        message: `Finished. ${matches.length} confirmed matches.`,
      },
      updatedAt: new Date().toISOString(),
    });
  } catch (error) {
    await saveActiveScan({
      ...scan,
      status: "error",
      error: error instanceof Error ? error.message : "Scan failed",
      updatedAt: new Date().toISOString(),
    });
  }
}

async function collectSources(scan: ActiveScan): Promise<ActiveScan> {
  if (scan.kind === "x-to-dev") {
    const { settings } = await getState();
    const list = await collectXPeople(settings.xSource);
    return collected(scan, list.people, "X", {
      warning: list.complete ? null : PARTIAL_LIST,
    });
  }

  const following = await collectDevtoPeople("following_users");
  const followers = await collectDevtoPeople("user_followers");
  const xList: CollectedList | null = await collectXPeople("following").catch(() => null);
  const warnings = [
    following.complete && followers.complete ? null : PARTIAL_LIST,
    xList?.complete ? null : UNKNOWN_FOLLOWS,
  ].filter(Boolean);

  return collected(scan, mergePeople([following.people, followers.people]), "dev.to", {
    xFollowingHandles: xList?.people.map((person) => person.handle) ?? [],
    xFollowingComplete: xList?.complete ?? false,
    warning: warnings.join(" ") || null,
  });
}

async function collected(
  scan: ActiveScan,
  people: SourcePerson[],
  label: string,
  extra: Partial<ActiveScan>,
): Promise<ActiveScan> {
  if (people.length === 0) {
    throw new Error(`No accounts found in your ${label} list.`);
  }
  const next: ActiveScan = {
    ...scan,
    ...extra,
    sourcePeople: people,
    progress: {
      phase: "collecting",
      current: people.length,
      total: people.length,
      message: `Collected ${people.length} ${label} accounts.`,
    },
    updatedAt: new Date().toISOString(),
  };
  await saveActiveScan(next);
  return next;
}
