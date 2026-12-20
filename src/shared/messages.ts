import type { RuntimeMessage, ScanKind, SessionStatus } from "./types";

const MESSAGE_TYPES = new Set([
  "GET_SESSION_STATUS",
  "SESSION_STATUS",
  "GET_PAGE_REPORT",
  "PAGE_REPORT",
  "START_SCAN",
  "CANCEL_SCAN",
  "RESUME_SCAN",
  "LOOKUP_PROFILE",
  "COLLECT_X_LIST",
  "COLLECT_X_PROFILE",
  "COLLECTED_PROFILE",
  "COLLECT_DEVTO_LIST",
  "COLLECTED_LIST",
  "COLLECT_ERROR",
  "SCAN_UPDATED",
]);

export function isRuntimeMessage(value: unknown): value is RuntimeMessage {
  if (typeof value !== "object" || value === null || !("type" in value)) {
    return false;
  }
  return MESSAGE_TYPES.has(String((value as { type: unknown }).type));
}

export async function requestSessionStatus(): Promise<SessionStatus> {
  const response = (await chrome.runtime.sendMessage({
    type: "GET_SESSION_STATUS",
  } satisfies RuntimeMessage)) as RuntimeMessage | undefined;

  if (response?.type === "SESSION_STATUS") {
    return response.status;
  }

  return {
    x: emptyPresence(),
    devto: emptyPresence(),
  };
}

export async function startScan(kind: ScanKind): Promise<void> {
  await chrome.runtime.sendMessage({
    type: "START_SCAN",
    kind,
  } satisfies RuntimeMessage);
}

export async function cancelScan(): Promise<void> {
  await chrome.runtime.sendMessage({ type: "CANCEL_SCAN" } satisfies RuntimeMessage);
}

export async function resumeScan(): Promise<void> {
  await chrome.runtime.sendMessage({ type: "RESUME_SCAN" } satisfies RuntimeMessage);
}

export async function lookupProfile(kind: ScanKind, handle: string): Promise<void> {
  await chrome.runtime.sendMessage({
    type: "LOOKUP_PROFILE",
    kind,
    handle,
  } satisfies RuntimeMessage);
}

function emptyPresence(): SessionStatus["x"] {
  return {
    open: false,
    signedIn: false,
    handle: null,
    url: null,
    dashboardList: null,
  };
}
