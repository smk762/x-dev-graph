# Privacy policy

X Dev Graph is a local-first Chrome extension. It runs entirely in your browser.

## Summary

- No remote backend
- No analytics, telemetry, crash reporting, or advertising
- No API keys
- No sale or sharing of personal data
- Scan data stays in `chrome.storage.local` on this device

## What the extension reads

When you use it, the extension reads pages and public profile information needed to map your developer network:

- Your signed-in X mutuals or following list, from an X tab you already have open
- Your signed-in dev.to following and followers lists, from `dev.to/dashboard/following_users` and `dev.to/dashboard/user_followers`
- Public profile fields on developer platforms, such as linked social handles, websites, and bios

Those reads use your existing browser session where a signed-in page is required. The extension does not ask you to paste cookies or tokens.

## What the extension stores

The extension stores the following in `chrome.storage.local`:

- UI settings, such as whether to read X mutuals or following
- Scan progress, so a scan can be cancelled or resumed
- Timestamped scan results and match proofs, once scanners ship

This data stays on your computer. Uninstalling the extension removes it with Chrome's extension storage, unless you export a copy yourself.

## What leaves the browser

Lookups go from your browser to the platforms being mapped (X, dev.to, GitHub, Hashnode, Substack, Bluesky) so the extension can read public profile information. Those requests are the same class of traffic as visiting the pages yourself.

The extension does not send your lists, matches, or settings to the developer or to any other server operated for this project.

## What the extension never does

- Follow, unfollow, post, like, or DM
- Inject ads or trackers
- Load remote scripts, fonts, or analytics
- Request access to every website

## Permissions

| Permission | Why |
| --- | --- |
| `storage` | Save settings and, later, scan snapshots locally |
| `sidePanel` | Show the graph workspace |
| Host access to X and dev.to | Detect signed-in source tabs and, later, read your lists |

Later milestones will add host access only for the platforms being looked up.

## Contact

This repository does not operate a data-collection service. Privacy questions belong with the project maintainer in the repository issues, once the project is published.
