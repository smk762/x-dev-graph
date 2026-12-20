# Screenshots

The images in `store/images/` show the real extension UI running against local demo pages. Every person in them is fictional, so no real follow list is published.

1. Single-profile search with proof labels
2. X to developer platforms results
3. Reverse scan flagging a dev.to connection who is not followed on X
4. Scanner controls and settings

Retake them when the UI changes. Use 1280x800, and do not show real people's follow lists, private DMs, emails or unrelated tabs.

## Before each upload

Demo pages do not prove that X or dev.to still use the markup the readers expect. Load `dist/` in a signed-in Chrome profile and check:

- A single search for an X handle and for a dev.to username
- Both scans, started from the X and dev.to home pages
- Cancel, then Resume
- The optional website access prompt, both allowed and declined
