import { LOOKUP_DELAY_MS } from "../shared/constants";

let lastRequestAt = 0;

export async function politeFetch(
  url: string,
  init: RequestInit = {},
): Promise<Response | null> {
  const wait = Math.max(0, LOOKUP_DELAY_MS - (Date.now() - lastRequestAt));
  if (wait > 0) {
    await sleep(wait);
  }
  lastRequestAt = Date.now();

  try {
    const response = await fetch(url, {
      ...init,
      credentials: "omit",
      redirect: "follow",
    });
    if (!response.ok) {
      return null;
    }
    return response;
  } catch {
    return null;
  }
}

export async function fetchText(url: string): Promise<string | null> {
  const response = await politeFetch(url);
  if (!response) {
    return null;
  }
  try {
    return await response.text();
  } catch {
    return null;
  }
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
