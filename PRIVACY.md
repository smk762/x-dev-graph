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
- A single X profile you search for, opened in a background tab that closes after it is read
- Your signed-in dev.to following and followers lists, from `dev.to/dashboard/following_users` and `dev.to/dashboard/user_followers`
- Public profile fields on developer platforms, such as linked social handles, websites, and bios
- Optional personal websites, only if you grant website access during a scan

Those reads use your existing browser session where a signed-in page is required. The extension does not ask you to paste cookies or tokens.

## What the extension stores

The extension stores the following in `chrome.storage.local`:

- UI settings, such as whether to read X mutuals or following
- Scan progress, so a scan can be cancelled or resumed
- Timestamped scan results and match proofs
- Your most recent single-profile search and its result

This data stays on your computer. Uninstalling the extension removes it with Chrome's extension storage, unless you export a copy yourself.

## What leaves the browser

Lookups go from your browser to the platforms being mapped (X, dev.to, GitHub, Hashnode, Substack, Bluesky) and, if you allow it, to personal websites linked from those profiles. Those requests are the same class of traffic as visiting the pages yourself.

The extension does not send your lists, matches, or settings to the developer or to any other server operated for this project.

## What the extension never does

- Follow, unfollow, post, like, or DM
- Inject ads or trackers
- Load remote scripts, fonts, or analytics
- Require access to every website

## Permissions

| Permission | Why |
| --- | --- |
| `storage` | Save settings and scan snapshots locally |
| `sidePanel` | Show the graph workspace |
| `scripting` | Reattach a reader after the extension opens a source list |
| Host access to X, dev.to, GitHub, Hashnode, Substack, Bluesky | Read signed-in lists and public profiles |
| Optional website access | Verify personal-site hops during a scan |

## Contact

Privacy questions belong in this repository's GitHub issues.
