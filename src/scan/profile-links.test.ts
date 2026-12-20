import { describe, expect, it } from "vitest";
import {
  githubWebsite,
  hashnodeProfileLinks,
  relMeLinks,
  soleHandle,
  substackProfileLinks,
  xHandlesFromUrls,
} from "./profile-links";

// Trimmed from live pages, December 2026.
const GITHUB = `
<meta name="twitter:site" content="@github" />
<img alt="@sindresorhus" src="a.png" />
<li itemprop="url" class="vcard-detail"><svg></svg>
  <a rel="nofollow me" class="Link--primary" href="https://sindresorhus.com/apps">site</a></li>
<li itemprop="social"><a rel="nofollow me" href="https://twitter.com/sindresorhus">@sindresorhus</a></li>
<article><a rel="nofollow" href="https://x.com/someoneelse">a friend</a></article>`;

const HASHNODE_SITE = `<script type="application/ld+json">{"@type":"Organization","founder":[{"@type":"Person","sameAs":"https://x.com/fazlerocks"}],"sameAs":["https://x.com/hashnode","https://linkedin.com/company/hashnode"]}</script>
<a href="https://x.com/hashnode?utm_source=hashnode">@hashnode on X</a>`;
const HASHNODE_PROFILE = `${HASHNODE_SITE}<script>push("{\\\\\\"@type\\\\\\":\\\\\\"ProfilePage\\\\\\",\\\\\\"mainEntity\\\\\\":{\\\\\\"sameAs\\\\\\":[\\\\\\"https://twitter.com/lo_victoria2666\\\\\\",\\\\\\"https://github.com/victoria-lo\\\\\\"]}}")</script>`;

describe("profile links", () => {
  it("reads only the links a GitHub user listed", () => {
    expect(xHandlesFromUrls(relMeLinks(GITHUB))).toEqual(["sindresorhus"]);
    expect(githubWebsite(GITHUB)).toBe("https://sindresorhus.com/apps");
  });

  it("finds nothing on a GitHub profile without an X link", () => {
    const html = '<meta name="twitter:site" content="@github" /><img alt="@torvalds" />';
    expect(relMeLinks(html)).toEqual([]);
    expect(githubWebsite(html)).toBeNull();
  });

  it("skips the company accounts on every Hashnode page", () => {
    expect(hashnodeProfileLinks(HASHNODE_PROFILE)).toEqual([
      "https://twitter.com/lo_victoria2666",
      "https://github.com/victoria-lo",
    ]);
    expect(hashnodeProfileLinks(HASHNODE_SITE)).toBeNull();
  });

  it("reads Substack profile links in plain and escaped JSON", () => {
    const json = '{"userLinks":[{"type":"twitter","url":"https://x.com/GergelyOrosz"}],"x":1}';
    expect(substackProfileLinks(json)).toEqual(["https://x.com/GergelyOrosz"]);
    expect(substackProfileLinks(json.replace(/"/g, '\\"'))).toEqual([
      "https://x.com/GergelyOrosz",
    ]);
  });

  it("does not guess between several handles", () => {
    expect(soleHandle(["a", "b"])).toBeNull();
    expect(soleHandle(["a"])).toBe("a");
  });
});
