import { LOOKUP_DELAY_MS, LOOKUP_TIMEOUT_MS } from "../shared/constants";

let nextSlot = 0;

export async function politeFetch(
  url: string,
  init: RequestInit = {},
): Promise<Response | null> {
  // Reserve a slot before waiting so a scan and a profile search share one rate limit.
  const slot = Math.max(Date.now(), nextSlot);
  nextSlot = slot + LOOKUP_DELAY_MS;
  await sleep(slot - Date.now());

  try {
    const response = await fetch(url, {
      ...init,
      credentials: "omit",
      redirect: "follow",
      signal: AbortSignal.timeout(LOOKUP_TIMEOUT_MS),
    });
    if (!response.ok) {
      return null;
    }
    return response;
  } catch {
    return null;
  }
}

export async function fetchPage(
  url: string,
): Promise<{ url: string; text: string } | null> {
  const response = await politeFetch(url);
  if (!response) {
    return null;
  }
  try {
    return { url: response.url || url, text: await response.text() };
  } catch {
    return null;
  }
}

export async function fetchText(url: string): Promise<string | null> {
  return (await fetchPage(url))?.text ?? null;
}

export async function fetchJson<T>(url: string): Promise<T | null> {
  const response = await politeFetch(url, {
    headers: { Accept: "application/json" },
  });
  if (!response) {
    return null;
  }
  try {
    return (await response.json()) as T;
  } catch {
    return null;
  }
}

export function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => {
    setTimeout(resolve, ms);
  });
}

export async function canFetchOrigin(url: string): Promise<boolean> {
  try {
    const origin = `${new URL(url).origin}/*`;
    return await chrome.permissions.contains({ origins: [origin] });
  } catch {
    return false;
  }
}
