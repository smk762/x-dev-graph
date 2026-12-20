const URL_RE = /https?:\/\/[^\s)\]>'"]+/gi;
// A bare @name is ambiguous (Bluesky mention, CSS at-rule), so the text must name X.
const X_MENTION_RE =
  /(?:^|[^A-Za-z0-9_.])(?:twitter|x)(?:\s*[:\-–|/(]\s*|\s+)@([A-Za-z0-9_]{1,15})(?!\.?[A-Za-z0-9_])/gi;
const X_URL_RE =
  /(?<![A-Za-z0-9.-])(?:www\.|mobile\.)?(?:x|twitter)\.com\/(?:#!\/)?@?([A-Za-z0-9_]{1,15})(?![A-Za-z0-9_]|\/[A-Za-z])/gi;

export const RESERVED_X = new Set([
  "home",
  "explore",
  "search",
  "i",
  "intent",
  "share",
  "settings",
  "compose",
  "hashtag",
  "login",
  "messages",
  "notifications",
  "privacy",
  "tos",
]);

export function unique(values: string[]): string[] {
  return [...new Set(values.filter(Boolean))];
}

export function extractUrls(text: string | null | undefined): string[] {
  if (!text) {
    return [];
  }
  return unique(
    [...text.matchAll(URL_RE)].map((match) => match[0].replace(/[.,;]+$/, "")),
  );
}

export function extractXHandles(text: string | null | undefined): string[] {
  if (!text) {
    return [];
  }
  const handles: string[] = [];
  for (const match of text.matchAll(X_URL_RE)) {
    const handle = match[1];
    if (handle && !RESERVED_X.has(handle.toLowerCase())) {
      handles.push(handle.toLowerCase());
    }
  }
  for (const match of text.matchAll(X_MENTION_RE)) {
    const handle = match[1];
    if (handle && !RESERVED_X.has(handle.toLowerCase())) {
      handles.push(handle.toLowerCase());
    }
  }
  return unique(handles);
}

export function hostnameOf(url: string): string | null {
  try {
    return new URL(url).hostname.replace(/^www\./, "").toLowerCase();
  } catch {
    return null;
  }
}

export function pathParts(url: string): string[] {
  try {
    return new URL(url).pathname.split("/").filter(Boolean);
  } catch {
    return [];
  }
}

export function githubUsernameFromUrl(url: string): string | null {
  const host = hostnameOf(url);
  if (host !== "github.com") {
    return null;
  }
  const [user] = pathParts(url);
  if (!user || ["topics", "settings", "orgs", "marketplace"].includes(user)) {
    return null;
  }
  return user;
}

export function devtoUsernameFromUrl(url: string): string | null {
  const host = hostnameOf(url);
  if (host !== "dev.to") {
    return null;
  }
  const [user] = pathParts(url);
  if (
    !user ||
    ["dashboard", "enter", "search", "t", "pod", "videos", "live"].includes(user)
  ) {
    return null;
  }
  return user;
}

export function hashnodeUsernameFromUrl(url: string): string | null {
  const host = hostnameOf(url);
  if (!host) {
    return null;
  }
  if (host === "hashnode.com") {
    const parts = pathParts(url);
    if (parts[0]?.startsWith("@")) {
      return parts[0].slice(1);
    }
    return null;
  }
  if (host.endsWith(".hashnode.dev")) {
    return host.replace(/\.hashnode\.dev$/, "");
  }
  return null;
}

export function substackUsernameFromUrl(url: string): string | null {
  const host = hostnameOf(url);
  if (!host) {
    return null;
  }
  if (host === "substack.com") {
    const parts = pathParts(url);
    if (parts[0]?.startsWith("@")) {
      return parts[0].slice(1);
    }
    return null;
  }
  if (host.endsWith(".substack.com") && host !== "www.substack.com") {
    return host.replace(/\.substack\.com$/, "");
  }
  return null;
}

export function blueskyHandleFromUrl(url: string): string | null {
  const host = hostnameOf(url);
  if (host !== "bsky.app") {
    return null;
  }
  const parts = pathParts(url);
  if (parts[0] === "profile" && parts[1]) {
    return parts[1];
  }
  return null;
}

export function sameHandle(a: string | null | undefined, b: string | null | undefined): boolean {
  return Boolean(a && b && a.replace(/^@/, "").toLowerCase() === b.replace(/^@/, "").toLowerCase());
}

export function looksLikePersonalSite(url: string): boolean {
  const host = hostnameOf(url);
  if (!host) {
    return false;
  }
  const blocked = [
    "t.co",
    "x.com",
    "twitter.com",
    "dev.to",
    "github.com",
    "hashnode.com",
    "substack.com",
    "bsky.app",
    "linkedin.com",
    "youtube.com",
    "medium.com",
  ];
  return !blocked.some((item) => host === item || host.endsWith(`.${item}`));
}
