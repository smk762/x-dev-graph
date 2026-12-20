import { MAX_SNAPSHOTS, SCHEMA_VERSION, STORAGE_KEY } from "./constants";
import { DEFAULT_PLATFORMS } from "./platforms";
import type {
  ActiveScan,
  PlatformFlags,
  ProfileLookup,
  ScanSnapshot,
  Settings,
  StoredState,
  XSourceList,
} from "./types";

export const DEFAULT_SETTINGS: Settings = {
  xSource: "mutuals",
  platforms: { ...DEFAULT_PLATFORMS },
};

export const DEFAULT_STATE: StoredState = {
  schemaVersion: SCHEMA_VERSION,
  settings: {
    xSource: DEFAULT_SETTINGS.xSource,
    platforms: { ...DEFAULT_SETTINGS.platforms },
  },
  lastOpenedAt: null,
  activeScan: null,
  snapshots: [],
  lookup: null,
};

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isXSourceList(value: unknown): value is XSourceList {
  return value === "mutuals" || value === "following";
}

function parsePlatforms(value: unknown): PlatformFlags {
  const source = isRecord(value) ? value : {};
  return {
    devto: source.devto !== false,
    github: source.github !== false,
    hashnode: source.hashnode !== false,
    substack: source.substack !== false,
    bluesky: source.bluesky !== false,
  };
}

export function parseStoredState(value: unknown): StoredState {
  if (!isRecord(value)) {
    return structuredClone(DEFAULT_STATE);
  }

  const settings = isRecord(value.settings) ? value.settings : {};
  return {
    schemaVersion: SCHEMA_VERSION,
    settings: {
      xSource: isXSourceList(settings.xSource)
        ? settings.xSource
        : DEFAULT_SETTINGS.xSource,
      platforms: parsePlatforms(settings.platforms),
    },
    lastOpenedAt:
      typeof value.lastOpenedAt === "string" ? value.lastOpenedAt : null,
    activeScan: isRecord(value.activeScan)
      ? (value.activeScan as unknown as ActiveScan)
      : null,
    snapshots: Array.isArray(value.snapshots)
      ? (value.snapshots as ScanSnapshot[])
      : [],
    lookup: isRecord(value.lookup)
      ? (value.lookup as unknown as ProfileLookup)
      : null,
  };
}

let writeChain: Promise<unknown> = Promise.resolve();

function enqueueWrite<T>(task: () => Promise<T>): Promise<T> {
  const run = writeChain.then(task, task);
  writeChain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

export async function getState(): Promise<StoredState> {
  const raw = await chrome.storage.local.get(STORAGE_KEY);
  return parseStoredState(raw[STORAGE_KEY]);
}

async function writeState(state: StoredState): Promise<void> {
  await chrome.storage.local.set({ [STORAGE_KEY]: state });
}

export async function setState(state: StoredState): Promise<void> {
  await enqueueWrite(async () => {
    await writeState(state);
  });
}

export async function updateState(
  updater: (current: StoredState) => StoredState,
): Promise<StoredState> {
  return enqueueWrite(async () => {
    const current = await getState();
    const next = updater(current);
    await writeState(next);
    return next;
  });
}

export async function updateSettings(patch: {
  xSource?: Settings["xSource"];
  platforms?: Partial<PlatformFlags>;
}): Promise<StoredState> {
  return updateState((current) => ({
    ...current,
    settings: {
      xSource: patch.xSource ?? current.settings.xSource,
      platforms: {
        ...current.settings.platforms,
        ...patch.platforms,
      },
    },
  }));
}

export async function markOpened(): Promise<StoredState> {
  return updateState((current) => ({
    ...current,
    lastOpenedAt: new Date().toISOString(),
  }));
}

export async function saveActiveScan(scan: ActiveScan | null): Promise<StoredState> {
  return updateState((current) => ({
    ...current,
    activeScan: scan,
  }));
}

export async function pushSnapshot(snapshot: ScanSnapshot): Promise<StoredState> {
  return updateState((current) => ({
    ...current,
    snapshots: [
      snapshot,
      ...current.snapshots.filter((item) => item.id !== snapshot.id),
    ].slice(0, MAX_SNAPSHOTS),
  }));
}

export function subscribeState(
  listener: (state: StoredState) => void,
): () => void {
  const handler = (
    changes: { [key: string]: chrome.storage.StorageChange },
    area: string,
  ) => {
    if (area !== "local" || !(STORAGE_KEY in changes)) {
      return;
    }
    listener(parseStoredState(changes[STORAGE_KEY]?.newValue));
  };

  chrome.storage.onChanged.addListener(handler);
  return () => chrome.storage.onChanged.removeListener(handler);
}
