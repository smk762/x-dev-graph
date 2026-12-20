# Chrome Web Store listing

## Name

X Dev Graph

## Short description

Map your developer network between X and dev.to, GitHub, Hashnode, Substack, and Bluesky. Local-only and read-only.

## Full description

X Dev Graph helps you see which people in your X network also have profiles on developer platforms, and which of your dev.to connections you do not already follow on X.

It reads lists from tabs you are already signed into, then confirms a match only when a profile links back to X or a website/GitHub hop proves the connection. Bare username collisions are ignored.

What it does:
- Look up one person by X or dev.to handle
- Scan X mutuals or following for proof-backed profiles on dev.to, GitHub, Hashnode, Substack, and Bluesky
- Scan your dev.to following and followers, resolve X handles, and flag people you do not already follow on X
- Save timestamped scans locally, highlight newly discovered profiles, and export CSV or JSON

What it never does:
- Follow, unfollow, post, like, or DM
- Use paid APIs or API keys
- Send your lists to a remote backend
- Collect analytics or telemetry

## Category

Developer Tools

## Language

English

## Single purpose

Map a developer's network between X and developer platforms using proof-backed profile matches.

## Privacy practices tab

### Permission justifications

| Permission | Text to paste |
| --- | --- |
| `storage` | Saves the user's settings, scan progress and scan results on their own device. |
| `sidePanel` | Shows the scanner and match results next to the page the user is viewing. |
| `scripting` | Re-injects the extension's own packaged reader script into an X or dev.to tab that was open before the extension loaded. No remote or generated code is injected. |
| Host permissions | X and dev.to: read the follow lists and profiles the user asks to map. GitHub, raw.githubusercontent.com, Hashnode, Substack and the public Bluesky API: read public profiles to check whether they link back to the same person. All access is read-only. |
| Optional `https://*/*` | Requested at run time and can be declined. Lets the extension open the personal website linked from a profile to check that it links back to the same person. The site is not known in advance, so it cannot be listed individually. |

### Remote code

No, I am not using remote code.

### Data usage

Suggested answers; the publisher certifies them, so check them against the current form.

- Personally identifiable information: yes (names and public usernames)
- Website content: yes (public bios, links and follow lists)
- All other categories: no
- Certify all three statements: data is not sold, not used for unrelated purposes, and not used for creditworthiness or lending

Everything is processed and stored on the user's device. Nothing is sent to the developer.

### Privacy policy URL

https://github.com/smk762/x-dev-graph/blob/main/PRIVACY.md

## Images

- Icon: `public/icons/icon-128.png`
- Screenshots (1280x800): `store/images/screenshot-1.png` to `screenshot-4.png`
- Small promo tile (440x280): `store/images/promo-440x280.png`
