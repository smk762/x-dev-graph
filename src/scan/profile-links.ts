import { extractXHandles, unique } from "./links";

/**
 * Pages are full of handles that say nothing about the profile owner: avatar alt
 * text, `twitter:site` tags, site footers, CSS at-rules. These helpers return only
 * the links a person listed on their own profile.
 */

export interface PageAnchor {
  href: string;
  rel: string[];
}

export function pageAnchors(html: string): PageAnchor[] {
  const anchors: PageAnchor[] = [];
  for (const [tag] of html.matchAll(/<a\s[^>]*>/gi)) {
    const href = attribute(tag, "href");
    if (href && /^https?:\/\//i.test(href)) {
      anchors.push({
        href,
        rel: (attribute(tag, "rel") ?? "").toLowerCase().split(/\s+/).filter(Boolean),
      });
    }
  }
  return anchors;
}

/** GitHub marks the sidebar website and social accounts with rel="me". */
export function relMeLinks(html: string): string[] {
  return unique(
    pageAnchors(html)
      .filter((anchor) => anchor.rel.includes("me"))
      .map((anchor) => anchor.href),
  );
}

export function githubWebsite(html: string): string | null {
  const start = html.search(/<li[^>]*itemprop="url"/i);
  if (start < 0) {
    return null;
  }
  const end = html.indexOf("</li>", start);
  return pageAnchors(html.slice(start, end < 0 ? undefined : end))[0]?.href ?? null;
}

/** Returns null when the page is not a profile; Hashnode serves "User not found" with a 200. */
export function hashnodeProfileLinks(html: string): string[] | null {
  const text = unescapeQuotes(html);
  const start = text.indexOf('"@type":"ProfilePage"');
  if (start < 0) {
    return null;
  }
  // Organization and founder links sit in a separate JSON-LD block on every page.
  const end = text.indexOf("</script>", start);
  const block = text.slice(start, end < 0 ? undefined : end);
  return urlsIn(block.match(/"sameAs":\[([^\]]*)\]/)?.[1]);
}

export function substackProfileLinks(html: string): string[] {
  const text = unescapeQuotes(html);
  const links = text.match(/"userLinks":\[([^\]]*)\]/)?.[1];
  return unique(
    [...(links ?? "").matchAll(/"url":"(https?:[^"]+)"/g)].map((match) =>
      unescapeSlashes(match[1] ?? ""),
    ),
  );
}

export function xHandlesFromUrls(urls: string[]): string[] {
  return unique(urls.flatMap((url) => extractXHandles(url)));
}

/** With several different handles on a page there is no telling which is the owner's. */
export function soleHandle(handles: string[]): string | null {
  return handles.length === 1 ? (handles[0] ?? null) : null;
}

function urlsIn(text: string | undefined): string[] {
  return unique(
    [...(text ?? "").matchAll(/"(https?:[^"]+)"/g)].map((match) =>
      unescapeSlashes(match[1] ?? ""),
    ),
  );
}

function attribute(tag: string, name: string): string | null {
  const match = tag.match(new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, "i"));
  const value = match?.[1] ?? match?.[2];
  return value === undefined ? null : value.replace(/&amp;/g, "&").trim();
}

function unescapeQuotes(html: string): string {
  return html.replace(/\\+"/g, '"');
}

function unescapeSlashes(url: string): string {
  return url.replace(/\\+\//g, "/").replace(/\\+u0026/g, "&");
}
