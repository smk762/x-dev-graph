# X Dev Graph

X Dev Graph is a free, local-first Chrome extension that maps a developer's network in both directions between **X** and developer platforms: **dev.to**, **GitHub**, **Hashnode**, **Substack**, and **Bluesky**.

It uses your already signed-in browser tabs, public profile pages, and `chrome.storage.local`. There is no paid API, no API key, no remote backend, and no telemetry. The extension is strictly read-only: it never follows, unfollows, posts, or sends DMs.

## Why this exists

X's official API is paid. Forem's public API has no endpoint for the people you follow, and `GET /api/followers/users` needs a personal API key and disables CORS. Signed-in pages already show those lists:

- **X → Dev platforms** reads mutuals or following from a signed-in X tab.
- **dev.to → X** reads `dev.to/dashboard/following_users` and `dev.to/dashboard/user_followers`.

A match is confirmed only with proof. Bare username collisions are ignored. See [PLAN.md](PLAN.md) for the matching rules.

## Current status

Milestone 1 is in place: Manifest V3 scaffold, TypeScript + Vite, popup, side panel, local storage, and signed-in tab detection for X and dev.to.

Scanners, snapshot diffing, and Chrome Web Store packaging land in later milestones.

## Requirements

- Node.js 20+
- Google Chrome 116+ (or another Chromium browser with Manifest V3 side panel support)

## Setup

```bash
npm install
npm run build
```

Load the unpacked extension:

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked**
4. Select the `dist/` directory

Click the toolbar icon for the popup, then **Open side panel** for the full workspace.

For development with rebuilds:

```bash
npm run dev
```

Load `dist/` the same way. After each change, reload the extension on `chrome://extensions`.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite + CRXJS development build into `dist/` |
| `npm run build` | Typecheck, production build, manifest verification |
| `npm run typecheck` | TypeScript only |
| `npm run verify` | Check an existing `dist/` build |

## Permissions

Milestone 1 asks only for what the scaffold needs:

- `storage` — persist settings in `chrome.storage.local`
- `sidePanel` — the graph workspace
- Host access to `x.com`, `twitter.com`, and `dev.to` — detect signed-in source tabs

Later milestones will add host access for GitHub, Hashnode, Substack, and Bluesky lookups. The extension never requests `<all_urls>`.

## Privacy

Everything stays on your machine. Read [PRIVACY.md](PRIVACY.md).

## Project layout

```
manifest.config.ts     MV3 manifest
src/background/        Service worker
src/content/           X and dev.to page detectors
src/popup/             Toolbar popup
src/sidepanel/         Side panel workspace
src/shared/            Storage, messages, types
src/ui/                Shared UI
```

## License

[MIT](LICENSE)
