# Contributing

Thanks for helping with X Dev Graph.

## Ground rules

- Keep the extension local-first, read-only, and free of API keys.
- Never add follow, unfollow, post, like, or DM actions.
- Never treat a bare username collision as a confirmed match.
- Keep host permissions origin-specific. Do not add `<all_urls>` as a required permission.

## Setup

```bash
npm install
npm test
npm run build
```

Load `dist/` as an unpacked extension from `chrome://extensions`.

## Pull requests

1. Create a branch from `main`.
2. Keep the change focused.
3. Run `npm test` and `npm run build`.
4. Describe the user-visible effect and how you verified it.

## Releases

This project is a Chrome extension, not an npm package. Tagged GitHub releases attach a zip of the unpacked `dist/` build. Chrome Web Store publishing is a separate manual step.
