import type { RuntimeMessage, SessionStatus } from "./types";

export function isRuntimeMessage(value: unknown): value is RuntimeMessage {
  if (typeof value !== "object" || value === null || !("type" in value)) {
    return false;
  }
  const type = (value as { type: unknown }).type;
  return (
    type === "GET_SESSION_STATUS" ||
    type === "SESSION_STATUS" ||
    type === "GET_PAGE_REPORT" ||
    type === "PAGE_REPORT"
  );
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

function emptyPresence(): SessionStatus["x"] {
  return {
    open: false,
    signedIn: false,
    handle: null,
    url: null,
    dashboardList: null,
  };
}
