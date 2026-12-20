import { getState, updateState } from "../shared/storage";
import type { ProfileLookup, ScanKind, SourcePerson } from "../shared/types";
import { withKeepAlive } from "./keep-alive";
import { resolveDevtoToX } from "./match-devto";
import { matchXPerson } from "./match-x";
import { collectXProfile } from "./tabs";

let currentId: string | null = null;

/** Checks one profile. Runs independently of scans and never writes a snapshot. */
export async function lookupProfile(kind: ScanKind, handle: string): Promise<void> {
  const lookup: ProfileLookup = {
    id: crypto.randomUUID(),
    kind,
    handle,
    status: "running",
    createdAt: new Date().toISOString(),
    match: null,
    collision: null,
    note: null,
    error: null,
  };
  currentId = lookup.id;
  await withKeepAlive(async () => {
    await updateState((state) => ({ ...state, lookup }));
    let result: ProfileLookup;
    try {
      result = {
        ...lookup,
        ...(kind === "x-to-dev" ? await fromX(handle) : await fromDevto(handle)),
        status: "done",
      };
    } catch (error) {
      result = {
        ...lookup,
        status: "error",
        error: error instanceof Error ? error.message : "Search failed.",
      };
    }
    // A newer search replaces this one.
    await updateState((state) =>
      state.lookup?.id === lookup.id ? { ...state, lookup: result } : state,
    );
  });
}

/** A search cannot outlive its service worker, so release one left "running". */
export async function releaseInterruptedLookup(): Promise<void> {
  const { lookup } = await getState();
  if (lookup?.status !== "running" || lookup.id === currentId) {
    return;
  }
  await updateState((state) =>
    state.lookup?.id === lookup.id
      ? {
          ...state,
          lookup: {
            ...state.lookup,
            status: "error",
            error: "The search was interrupted. Search again.",
          },
        }
      : state,
  );
}

async function fromX(handle: string): Promise<Partial<ProfileLookup>> {
  const { settings } = await getState();
  let person: SourcePerson;
  let note: string | null = null;
  try {
    person = await collectXProfile(handle);
  } catch (error) {
    const reason = error instanceof Error ? error.message : "The X profile could not be read.";
    note = `${reason} Only accounts with the same username were checked.`;
    person = {
      id: handle.toLowerCase(),
      handle,
      name: null,
      bio: null,
      urls: [],
      profileUrl: `https://x.com/${handle}`,
    };
  }
  return { ...(await matchXPerson(person, settings.platforms)), note };
}

async function fromDevto(handle: string): Promise<Partial<ProfileLookup>> {
  const resolved = await resolveDevtoToX(
    {
      id: handle.toLowerCase(),
      handle,
      name: null,
      bio: null,
      urls: [],
      profileUrl: `https://dev.to/${handle}`,
    },
    { handles: new Set(), complete: false },
  );
  return resolved.xHandle
    ? { match: resolved }
    : { note: resolved.unresolvedReason ?? null };
}
