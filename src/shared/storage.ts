import { SCHEMA_VERSION, STORAGE_KEY } from "./constants";
import { DEFAULT_PLATFORMS } from "./platforms";
import type { PlatformFlags, Settings, StoredState, XSourceList } from "./types";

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

export async function setState(state: StoredState): Promise<void> {
  await enqueueWrite(async () => {
    await chrome.storage.local.set({ [STORAGE_KEY]: state });
  });
}

export async function updateSettings(patch: {
  xSource?: Settings["xSource"];
  platforms?: Partial<PlatformFlags>;
}): Promise<StoredState> {
  return enqueueWrite(async () => {
    const current = await getState();
    const next: StoredState = {
      ...current,
      settings: {
        xSource: patch.xSource ?? current.settings.xSource,
        platforms: {
          ...current.settings.platforms,
          ...patch.platforms,
        },
      },
    };
    await chrome.storage.local.set({ [STORAGE_KEY]: next });
    return next;
  });
}

export async function markOpened(): Promise<StoredState> {
  return enqueueWrite(async () => {
    const current = await getState();
    const next: StoredState = {
      ...current,
      lastOpenedAt: new Date().toISOString(),
    };
    await chrome.storage.local.set({ [STORAGE_KEY]: next });
    return next;
  });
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
