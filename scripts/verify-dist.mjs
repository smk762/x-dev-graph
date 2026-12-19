import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";

const dist = resolve("dist");
const manifestPath = resolve(dist, "manifest.json");

if (!existsSync(manifestPath)) {
  fail("dist/manifest.json is missing. Run npm run build first.");
}

const manifest = JSON.parse(readFileSync(manifestPath, "utf8"));
const allowedPermissions = new Set(["storage", "sidePanel", "scripting"]);
const allowedHosts = new Set([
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
]);

if (manifest.manifest_version !== 3) {
  fail("manifest_version must be 3.");
}

if (manifest.background?.service_worker == null) {
  fail("MV3 service worker is missing.");
}

if (manifest.side_panel?.default_path == null) {
  fail("side_panel.default_path is missing.");
}

if (manifest.action?.default_popup == null) {
  fail("action.default_popup is missing.");
}

for (const permission of manifest.permissions ?? []) {
  if (!allowedPermissions.has(permission)) {
    fail(`Unexpected permission: ${permission}`);
  }
}

for (const host of manifest.host_permissions ?? []) {
  if (!allowedHosts.has(host)) {
    fail(`Unexpected host permission: ${host}`);
  }
}

if ((manifest.host_permissions ?? []).includes("<all_urls>")) {
  fail("Broad <all_urls> host permission is not allowed.");
}

if ((manifest.host_permissions ?? []).includes("https://*/*")) {
  fail("https://*/* must stay optional, not required.");
}

const requiredFiles = [
  manifest.background.service_worker,
  manifest.side_panel.default_path,
  manifest.action.default_popup,
  "icons/icon-16.png",
  "icons/icon-48.png",
  "icons/icon-128.png",
];

for (const file of requiredFiles) {
  if (!existsSync(resolve(dist, file))) {
    fail(`Built file missing: ${file}`);
  }
}

console.log("dist verification passed");
console.log(`  name: ${manifest.name}`);
console.log(`  version: ${manifest.version}`);
console.log(`  permissions: ${(manifest.permissions ?? []).join(", ")}`);
console.log(`  hosts: ${(manifest.host_permissions ?? []).join(", ")}`);

function fail(message) {
  console.error(`verify-dist: ${message}`);
  process.exit(1);
}
