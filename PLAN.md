# X Dev Graph plan

## Goal

Build a free, local-first Chrome extension (Manifest V3) that maps a developer's network bidirectionally between X and developer platforms: dev.to, GitHub, Hashnode, Substack, and Bluesky.

Constraints that stay in force for every milestone:

- No paid APIs
- No API keys
- No remote backend
- Persist in `chrome.storage.local`
- Strictly read-only: never auto-follow, unfollow, post, or DM
- Never treat a bare username collision as a match

## Architecture

```
Signed-in X tab ──► content script ──► source handles (mutuals / following)
Signed-in dev.to dashboard ──► content script ──► following + followers
                                         │
                                         ▼
                              service worker (rate-limited lookups)
                                         │
                    public profile pages / public JSON endpoints
                                         │
                                         ▼
                         proof-backed matches in chrome.storage.local
                                         │
                                         ▼
                              popup + side panel UI
```

The service worker owns scans, cancellation, and storage writes. Content scripts only read the current signed-in page. The UI never talks to third-party sites directly.

### Source lists

| Direction | Source | Why |
| --- | --- | --- |
| X → Dev platforms | Signed-in X mutuals or following | Avoids X's paid API |
| dev.to → X | `https://dev.to/dashboard/following_users` and `https://dev.to/dashboard/user_followers` | Forem has no "who I follow" API; `/api/followers/users` needs a personal key and disables CORS |

### Lookups

| Platform | Preferred read | Notes |
| --- | --- | --- |
| dev.to | `GET https://dev.to/api/users/by_username?url=<username>` | Returns `twitter_username`, `github_username`, `website_url` with no key |
| GitHub | Public profile page, social links, README | Unauthenticated REST is 60 requests/hour, so page reads are the default |
| Hashnode | Public profile / publication about page | Follow website and social links |
| Substack | Public profile / about page | Follow website and social links |
| Bluesky | Public profile | Look for an X link or website hop |

Host permissions stay origin-specific. `<all_urls>` is out of scope.

## Matching and verification

A match is confirmed only when at least one proof signal is present:

1. **Direct cross-link.** Example: dev.to `twitter_username`, or a Bluesky / GitHub / Hashnode / Substack profile that links back to X.
2. **Multi-hop match.** X bio or URL → personal website → GitHub profile, social links, or README → target platform.

Proof comes only from links a person listed on their own profile: GitHub `rel="me"` links and profile README, Hashnode `ProfilePage` data, Substack `userLinks`. Handles elsewhere in the page source (avatar alt text, `twitter:site`, site footers) are not proof.

"Not followed on X" is shown only when the whole X following list was read. Otherwise the status is unknown.

Username equality alone is never enough. In real testing on `@dragonhound3` (102 X mutuals), 4 of 9 confirmed dev.to profiles used a completely different username than X and were found only through website or GitHub hops.

For **dev.to → X**:

1. Call `GET https://dev.to/api/users/by_username?url=<username>`.
2. If `twitter_username` is present, treat that as a direct cross-link.
3. If `twitter_username` is blank, follow `github_username` and `website_url`.

Every confirmed match in the UI shows its proof, for example `Linked X handle` or `Verified via GitHub`.

Unconfirmed candidates may be listed separately as username collisions. They stay out of the confirmed graph.

## Data stored locally

`chrome.storage.local` holds:

- Settings (X source list, enabled platforms)
- Scan snapshots with timestamps
- In-progress scan state for cancel / resume
- Match records with proof labels and evidence URLs

No account tokens are stored. Session cookies stay in the browser and are used only by normal page loads and same-origin reads the user is already signed into.

## Milestones

### Milestone 1 — Scaffold (done)

- TypeScript + Vite + Manifest V3
- Popup and side panel UI
- `chrome.storage.local` settings store
- Signed-in tab detection
- `README.md`, `PLAN.md`, `PRIVACY.md`

### Milestone 2 — X → Dev platforms scanner (done)

- Extract mutuals or following from a signed-in X tab
- Rate-limited multi-hop lookups across the five platforms
- Progress UI with cancel and resume
- Proof labels on every confirmed match

### Milestone 3 — dev.to → X reverse scanner (done)

- Read signed-in following and followers dashboard pages
- Resolve X handles via `by_username`, then GitHub / website hops
- Flag people you do not already follow on X (display only)

### Milestone 4 — Snapshots and export (done)

- Save timestamped scans in `chrome.storage.local`
- Highlight profiles discovered since the previous scan
- Export CSV and JSON

### Single-profile search (done)

- Look up one X or dev.to profile by handle or link, without a scan
- Same proof rules as a scan; same-username accounts are listed separately as unproven
- Keeps only the latest search and never writes a snapshot

### Milestone 5 — Chrome Web Store prep (in repo, store upload remaining)

- Listing copy, icons, screenshots, promo tile
- Privacy disclosures consistent with `PRIVACY.md`
- GitHub release zip; Chrome Web Store upload stays manual

## Read-only invariant

The extension may read pages and public profile data. It must never click follow/unfollow, submit forms that change remote state, compose posts, or open DM flows on the user's behalf.
