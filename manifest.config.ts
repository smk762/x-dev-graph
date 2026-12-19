import { defineManifest } from "@crxjs/vite-plugin";
import pkg from "./package.json" with { type: "json" };

export default defineManifest((env) => ({
  manifest_version: 3,
  name: env.command === "serve" ? "[DEV] X Dev Graph" : "X Dev Graph",
  version: pkg.version,
  description:
    "Map your developer network between X and dev.to, GitHub, Hashnode, Substack, and Bluesky. Local-only and read-only.",
  minimum_chrome_version: "116",
  icons: {
    "16": "icons/icon-16.png",
    "32": "icons/icon-32.png",
    "48": "icons/icon-48.png",
    "128": "icons/icon-128.png",
  },
  action: {
    default_title: "X Dev Graph",
    default_popup: "src/popup/index.html",
    default_icon: {
      "16": "icons/icon-16.png",
      "32": "icons/icon-32.png",
      "48": "icons/icon-48.png",
    },
  },
  side_panel: {
    default_path: "src/sidepanel/index.html",
  },
  background: {
    service_worker: "src/background/index.ts",
    type: "module",
  },
  permissions: ["storage", "sidePanel", "scripting"],
  host_permissions: [
    "https://x.com/*",
    "https://twitter.com/*",
    "https://dev.to/*",
    "https://github.com/*",
    "https://raw.githubusercontent.com/*",
    "https://hashnode.com/*",
    "https://*.hashnode.dev/*",
    "https://substack.com/*",
    "https://*.substack.com/*",
    "https://bsky.app/*",
    "https://public.api.bsky.app/*",
  ],
  optional_host_permissions: ["https://*/*"],
  content_scripts: [
    {
      matches: ["https://x.com/*", "https://twitter.com/*"],
      js: ["src/content/x.ts"],
      run_at: "document_idle",
    },
    {
      matches: ["https://dev.to/*"],
      js: ["src/content/devto.ts"],
      run_at: "document_idle",
    },
  ],
}));
