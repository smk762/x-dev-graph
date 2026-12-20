# X Dev Graph

X Dev Graph is a free, local-first Chrome extension that maps a developer's network in both directions between **X** and developer platforms: **dev.to**, **GitHub**, **Hashnode**, **Substack**, and **Bluesky**.

It uses your already signed-in browser tabs, public profile pages, and `chrome.storage.local`. There is no paid API, no API key, no remote backend, and no telemetry. The extension is strictly read-only: it never follows, unfollows, posts, or sends DMs.

[![CI](https://github.com/smk762/x-dev-graph/actions/workflows/ci.yml/badge.svg)](https://github.com/smk762/x-dev-graph/actions/workflows/ci.yml)

## Why this exists

X's official API is paid. Forem's public API has no endpoint for the people you follow, and `GET /api/followers/users` needs a personal API key and disables CORS. Signed-in pages already show those lists:

- **X → Dev platforms** reads mutuals or following from a signed-in X tab.
- **dev.to → X** reads `dev.to/dashboard/following_users` and `dev.to/dashboard/user_followers`.

A match is confirmed only with proof. Bare username collisions are ignored. See [PLAN.md](PLAN.md) for the matching rules.

## Current status

Milestones 1–4 are implemented: scaffold, both scanners, proof labels, cancel/resume, local snapshots, new-match highlighting, and CSV/JSON export. You can also look up one profile at a time. Milestone 5 store assets live in [`store/`](store/).

## Requirements

- Node.js 20+
- Google Chrome 116+ (or another Chromium browser with Manifest V3 side panel support)

## Setup

```bash
npm install
npm test
npm run build
```

Load the unpacked extension:

1. Open `chrome://extensions`
2. Enable **Developer mode**
3. Click **Load unpacked**
4. Select the `dist/` directory

Click the toolbar icon for the popup, then **Open side panel** for the full workspace.

How to look up one person:

1. Under **Find one person**, pick X or dev.to and enter a handle, or paste a profile link.
2. For X, the extension opens the profile in a background tab, reads the bio and website, then closes the tab.
3. Proven matches show their proof. Accounts that only share the username are listed separately as unproven.

How to scan:

1. Sign in to X, and to dev.to if you want the reverse scan.
2. Open the side panel and start **X → Dev platforms** or **dev.to → X**.
3. If asked, allow optional website access so personal-site hops can be verified. Only the side panel asks; the popup uses whatever you already allowed.
4. The extension brings your X or dev.to tab to the front while it reads the list, because X only loads more rows in a visible tab. Keep that tab open and in front until matching starts. Cancel and resume from the same panel.

## Scripts

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite + CRXJS development build into `dist/` |
| `npm test` | Unit tests for matching helpers, diffs, and export |
| `npm run build` | Typecheck, production build, manifest verification |
| `npm run pack` | Build and zip `dist/` for a GitHub release |

## Publishing

This is a Chrome extension, not an npm package. Do not publish it to the npm registry.

- GitHub Releases attach a zip of the unpacked build when you push a `v*` tag.
- Chrome Web Store upload is a separate step using the zip and [`store/LISTING.md`](store/LISTING.md).
- npm trusted publishing / OIDC is for packages on npm. It does not apply here.

## Permissions

- `storage` — persist settings and scans in `chrome.storage.local`
- `sidePanel` — the graph workspace
- `scripting` — recover a content script after the extension navigates a source tab
- Host access to X, dev.to, GitHub, Hashnode, Substack, and Bluesky
- Optional `https://*/*` — only if you allow personal-website hops during a scan

The extension never requires `<all_urls>`.

## Privacy

Everything stays on your machine. Read [PRIVACY.md](PRIVACY.md).

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md) and [SECURITY.md](SECURITY.md).

## License

[MIT](LICENSE)
