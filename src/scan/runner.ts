import { OPTIONAL_WEB_ORIGINS } from "../shared/constants";
import {
  getState,
  pushSnapshot,
  saveActiveScan,
} from "../shared/storage";
import type {
  ActiveScan,
  CollectedList,
  RuntimeMessage,
  ScanKind,
  SourcePerson,
} from "../shared/types";
import { dashboardListFromUrl, isDevtoUrl, isXUrl } from "../shared/urls";
import { latestSnapshot, markNewMatches } from "./diff";
import { sleep } from "./http";
import { mergePeople, resolveDevtoToX } from "./match-devto";
import { matchXPerson } from "./match-x";

let running = false;
let cancelRequested = false;

export function requestCancel(): void {
  cancelRequested = true;
}

export async function startScan(kind: ScanKind): Promise<void> {
  if (running) {
    return;
  }
  cancelRequested = false;
  const scan: ActiveScan = {
    id: crypto.randomUUID(),
    kind,
    status: "collecting",
    startedAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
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
  };
  await saveActiveScan(scan);
  await runScan(scan.id);
}

export async function resumeScan(): Promise<void> {
  const state = await getState();
  if (!state.activeScan) {
    return;
  }
  cancelRequested = false;
  await runScan(state.activeScan.id);
}

async function runScan(scanId: string): Promise<void> {
  if (running) {
    return;
  }
  running = true;
  try {
    let scan = await loadScan(scanId);
    if (!scan) {
      return;
    }

    if (scan.sourcePeople.length === 0) {
      scan = await collectSources(scan);
      if (!scan || scan.status === "error" || scan.status === "cancelled") {
        return;
      }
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

    const following = new Set(scan.xFollowingHandles.map((handle) => handle.toLowerCase()));

    for (let index = scan.cursor; index < scan.sourcePeople.length; index += 1) {
      if (cancelRequested) {
        await saveActiveScan({
          ...scan,
          status: "cancelled",
          cursor: index,
          progress: {
            ...scan.progress,
            current: index,
            message: "Scan cancelled. Resume to continue.",
          },
          updatedAt: new Date().toISOString(),
        });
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
    const scan = await loadScan(scanId);
    if (scan) {
      await saveActiveScan({
        ...scan,
        status: "error",
        error: error instanceof Error ? error.message : "Scan failed",
        updatedAt: new Date().toISOString(),
      });
    }
  } finally {
    running = false;
  }
}

async function collectSources(scan: ActiveScan): Promise<ActiveScan | null> {
  if (scan.kind === "x-to-dev") {
    const state = await getState();
    const people = await collectXPeople(state.settings.xSource);
    const next: ActiveScan = {
      ...scan,
      sourcePeople: people,
      xFollowingHandles: people.map((person) => person.handle),
      progress: {
        phase: "collecting",
        current: people.length,
        total: people.length,
        message: `Collected ${people.length} X accounts.`,
      },
      updatedAt: new Date().toISOString(),
    };
    await saveActiveScan(next);
    return next;
  }

  const following = await collectDevtoPeople("following_users");
  const followers = await collectDevtoPeople("user_followers");
  const people = mergePeople([following, followers]);
  let xFollowingHandles: string[] = [];
  try {
    const xPeople = await collectXPeople("following");
    xFollowingHandles = xPeople.map((person) => person.handle);
  } catch {
    xFollowingHandles = [];
  }

  const next: ActiveScan = {
    ...scan,
    sourcePeople: people,
    xFollowingHandles,
    progress: {
      phase: "collecting",
      current: people.length,
      total: people.length,
      message: `Collected ${people.length} dev.to accounts.`,
    },
    updatedAt: new Date().toISOString(),
  };
  await saveActiveScan(next);
  return next;
}

async function collectXPeople(source: "mutuals" | "following"): Promise<SourcePerson[]> {
  const tab = await ensureTab(
    (url) => isXUrl(url),
    async (handle) => `https://x.com/${handle}/following`,
  );
  if (!tab.id) {
    throw new Error("Open a signed-in X tab first.");
  }
  const list = await collectFromTab(tab.id, {
    type: "COLLECT_X_LIST",
    source,
  });
  return list.people;
}

async function collectDevtoPeople(
  list: "following_users" | "user_followers",
): Promise<SourcePerson[]> {
  const tab = await ensureTab(
    (url) => isDevtoUrl(url) && dashboardListFromUrl(url) === list,
    async () => `https://dev.to/dashboard/${list}`,
    (url) => isDevtoUrl(url),
  );
  if (!tab.id) {
    throw new Error("Open a signed-in dev.to tab first.");
  }
  if (dashboardListFromUrl(tab.url) !== list) {
    await chrome.tabs.update(tab.id, {
      url: `https://dev.to/dashboard/${list}`,
    });
    await waitForTab(tab.id);
  }
  const collected = await collectFromTab(tab.id, { type: "COLLECT_DEVTO_LIST" });
  return collected.people.map((person) => ({
    ...person,
    list: list === "following_users" ? "following" : "followers",
  }));
}

async function ensureTab(
  exact: (url: string | undefined) => boolean,
  fallbackUrl: (handle: string) => Promise<string> | string,
  loose?: (url: string | undefined) => boolean,
): Promise<chrome.tabs.Tab> {
  const tabs = await chrome.tabs.query({});
  const exactTab = tabs.find((tab) => exact(tab.url));
  if (exactTab) {
    return exactTab;
  }
  const looseTab = tabs.find((tab) => (loose ?? exact)(tab.url));
  if (looseTab?.id) {
    const reportHandle = looseTab.url?.includes("x.com/")
      ? await currentXHandle(looseTab.id)
      : "dashboard";
    const url = await fallbackUrl(reportHandle ?? "");
    if (!reportHandle && url.includes("x.com//")) {
      throw new Error("Could not read the signed-in X handle.");
    }
    await chrome.tabs.update(looseTab.id, { url });
    await waitForTab(looseTab.id);
    const updated = await chrome.tabs.get(looseTab.id);
    return updated;
  }
  throw new Error("Open the signed-in source tab first.");
}

async function currentXHandle(tabId: number): Promise<string | null> {
  try {
    const response = (await chrome.tabs.sendMessage(tabId, {
      type: "GET_PAGE_REPORT",
    } satisfies RuntimeMessage)) as RuntimeMessage | undefined;
    if (response?.type === "PAGE_REPORT") {
      return response.report.handle;
    }
  } catch {
    return null;
  }
  return null;
}

async function collectFromTab(
  tabId: number,
  message: RuntimeMessage,
): Promise<CollectedList> {
  await ensureContentScript(tabId);
  const response = (await chrome.tabs.sendMessage(tabId, message)) as
    | RuntimeMessage
    | undefined;
  if (response?.type === "COLLECTED_LIST") {
    return response.list;
  }
  if (response?.type === "COLLECT_ERROR") {
    throw new Error(response.error);
  }
  throw new Error("The source tab did not return a list.");
}

async function ensureContentScript(tabId: number): Promise<void> {
  try {
    await chrome.tabs.sendMessage(tabId, {
      type: "GET_PAGE_REPORT",
    } satisfies RuntimeMessage);
  } catch {
    const tab = await chrome.tabs.get(tabId);
    const manifest = chrome.runtime.getManifest();
    const entry = manifest.content_scripts?.find((script) =>
      script.matches?.some((pattern) =>
        isXUrl(tab.url) ? pattern.includes("x.com") : pattern.includes("dev.to"),
      ),
    );
    if (!entry?.js?.length) {
      throw new Error("Reload the source tab and try the scan again.");
    }
    await chrome.scripting.executeScript({
      target: { tabId },
      files: entry.js,
    });
    await sleep(400);
  }
}

async function waitForTab(tabId: number): Promise<void> {
  for (let i = 0; i < 40; i += 1) {
    const tab = await chrome.tabs.get(tabId);
    if (tab.status === "complete") {
      await sleep(800);
      return;
    }
    await sleep(250);
  }
}

async function loadScan(scanId: string): Promise<ActiveScan | null> {
  const state = await getState();
  return state.activeScan?.id === scanId ? state.activeScan : state.activeScan;
}

export async function requestWebsitePermission(): Promise<boolean> {
  return chrome.permissions.request({
    origins: [...OPTIONAL_WEB_ORIGINS],
  });
}

