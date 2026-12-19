import { DEVTO_HOST, X_HOSTS } from "./constants";

export function hostnameOf(url: string | undefined): string | null {
  if (!url) {
    return null;
  }
  try {
    return new URL(url).hostname.replace(/^www\./, "");
  } catch {
    return null;
  }
}

export function isXUrl(url: string | undefined): boolean {
  const host = hostnameOf(url);
  return host !== null && (X_HOSTS as readonly string[]).includes(host);
}

export function isDevtoUrl(url: string | undefined): boolean {
  return hostnameOf(url) === DEVTO_HOST;
}

export function dashboardListFromUrl(
  url: string | undefined,
): "following_users" | "user_followers" | null {
  if (!url) {
    return null;
  }
  try {
    const path = new URL(url).pathname.replace(/\/+$/, "");
    if (path === "/dashboard/following_users") {
      return "following_users";
    }
    if (path === "/dashboard/user_followers") {
      return "user_followers";
    }
    return null;
  } catch {
    return null;
  }
}
