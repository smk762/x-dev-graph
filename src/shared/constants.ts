export const STORAGE_KEY = "xDevGraph.v1";
export const SCHEMA_VERSION = 2;

export const X_HOSTS = ["x.com", "twitter.com"] as const;
export const DEVTO_HOST = "dev.to";

export const PLATFORM_IDS = [
  "devto",
  "github",
  "hashnode",
  "substack",
  "bluesky",
] as const;

export const LOOKUP_DELAY_MS = 450;
export const LOOKUP_TIMEOUT_MS = 15_000;
export const MAX_SNAPSHOTS = 12;
export const OPTIONAL_WEB_ORIGINS = ["https://*/*"] as const;

export const REQUIRED_HOSTS = [
  "https://x.com/*",
  "https://twitter.com/*",
  "https://dev.to/*",
  "https://github.com/*",
  "https://raw.githubusercontent.com/*",
  "https://hashnode.com/*",
  "https://*.hashnode.dev/*",
  "https://substack.com/*",
  "https://*.substack.com/*",
  "https://public.api.bsky.app/*",
] as const;
