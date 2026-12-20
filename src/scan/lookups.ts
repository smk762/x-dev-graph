import type { PlatformId } from "../shared/types";
import { canFetchOrigin, fetchJson, fetchPage, fetchText } from "./http";
import {
  blueskyHandleFromUrl,
  devtoUsernameFromUrl,
  extractUrls,
  extractXHandles,
  githubUsernameFromUrl,
  hashnodeUsernameFromUrl,
  hostnameOf,
  pathParts,
  substackUsernameFromUrl,
  unique,
} from "./links";
import {
  githubWebsite,
  hashnodeProfileLinks,
  pageAnchors,
  relMeLinks,
  soleHandle,
  substackProfileLinks,
  xHandlesFromUrls,
} from "./profile-links";

export interface DevtoUser {
  username: string;
  name: string | null;
  twitter_username: string | null;
  github_username: string | null;
  website_url: string | null;
  summary: string | null;
}

export interface GithubProfile {
  username: string;
  urls: string[];
  xHandles: string[];
  /** The owner's X handle, or null when the profile does not settle on one. */
  ownXHandle: string | null;
  website: string | null;
}

export interface PlatformProfile {
  platform: PlatformId;
  username: string;
  profileUrl: string;
  urls: string[];
  xHandles: string[];
}

export async function lookupDevto(username: string): Promise<DevtoUser | null> {
  const data = await fetchJson<DevtoUser>(
    `https://dev.to/api/users/by_username?url=${encodeURIComponent(username)}`,
  );
  if (!data?.username) {
    return null;
  }
  return data;
}

export async function lookupGithub(username: string): Promise<GithubProfile | null> {
  const html = await fetchText(`https://github.com/${encodeURIComponent(username)}`);
  if (!html || /This is not the web page you are looking for/i.test(html)) {
    return null;
  }

  const readme =
    (await fetchText(
      `https://raw.githubusercontent.com/${encodeURIComponent(username)}/${encodeURIComponent(username)}/HEAD/README.md`,
    )) ??
    (await fetchText(
      `https://raw.githubusercontent.com/${encodeURIComponent(username)}/${encodeURIComponent(username)}/master/README.md`,
    ));

  const listed = relMeLinks(html);
  const readmeUrls = extractUrls(readme);
  const listedHandles = xHandlesFromUrls(listed);
  const readmeHandles = xHandlesFromUrls(readmeUrls);

  return {
    username,
    urls: unique([...listed, ...readmeUrls]),
    xHandles: unique([...listedHandles, ...readmeHandles]),
    ownXHandle: listedHandles[0] ?? soleHandle(readmeHandles),
    website: githubWebsite(html),
  };
}

export async function lookupHashnode(username: string): Promise<PlatformProfile | null> {
  const profileUrl = `https://hashnode.com/@${encodeURIComponent(username)}`;
  const html = await fetchText(profileUrl);
  const links = html ? hashnodeProfileLinks(html) : null;
  return links ? profileFromLinks("hashnode", username, profileUrl, links) : null;
}

export async function lookupSubstack(username: string): Promise<PlatformProfile | null> {
  const profileUrl = `https://substack.com/@${encodeURIComponent(username)}`;
  const profile = await fetchPage(profileUrl);
  // Substack redirects unknown users to a search page.
  if (profile && pathParts(profile.url)[0]?.startsWith("@")) {
    return profileFromLinks(
      "substack",
      username,
      profileUrl,
      substackProfileLinks(profile.text),
    );
  }

  const publicationUrl = `https://${encodeURIComponent(username)}.substack.com`;
  const publication = await fetchPage(publicationUrl);
  if (!publication || hostnameOf(publication.url) === "substack.com") {
    return null;
  }
  return profileFromLinks(
    "substack",
    username,
    publicationUrl,
    pageAnchors(publication.text).map((anchor) => anchor.href),
  );
}

export async function lookupBluesky(handle: string): Promise<PlatformProfile | null> {
  const actor = handle.includes(".") ? handle : `${handle}.bsky.social`;
  const data = await fetchJson<{
    handle?: string;
    displayName?: string;
    description?: string;
  }>(
    `https://public.api.bsky.app/xrpc/app.bsky.actor.getProfile?actor=${encodeURIComponent(actor)}`,
  );
  if (!data?.handle) {
    return null;
  }
  const text = `${data.displayName ?? ""}\n${data.description ?? ""}`;
  return {
    platform: "bluesky",
    username: data.handle,
    profileUrl: `https://bsky.app/profile/${data.handle}`,
    urls: extractUrls(text),
    xHandles: extractXHandles(text),
  };
}

export interface WebsitePage {
  xHandles: string[];
  ownXHandle: string | null;
  github: string[];
}

export async function lookupWebsite(url: string): Promise<WebsitePage | null> {
  if (!(await canFetchOrigin(url))) {
    return null;
  }
  const html = await fetchText(url);
  if (!html) {
    return null;
  }
  const links = pageAnchors(html).map((anchor) => anchor.href);
  const xHandles = xHandlesFromUrls(links);
  return {
    xHandles,
    ownXHandle: soleHandle(xHandlesFromUrls(relMeLinks(html))) ?? soleHandle(xHandles),
    // Repository links often point at other people's projects; profile links rarely do.
    github: unique(
      links
        .filter((link) => pathParts(link).length === 1)
        .map(githubUsernameFromUrl)
        .filter((value): value is string => Boolean(value)),
    ),
  };
}

/** X wraps every bio link in t.co. Browsers get a small page that names the target. */
export async function expandShortLink(url: string): Promise<string | null> {
  if (hostnameOf(url) !== "t.co") {
    return url;
  }
  if (!(await canFetchOrigin(url))) {
    return null;
  }
  const page = await fetchPage(url.replace(/^http:/i, "https:"));
  if (!page) {
    return null;
  }
  return hostnameOf(page.url) === "t.co" ? shortLinkTarget(page.text) : page.url;
}

export function shortLinkTarget(html: string): string | null {
  const target = html.match(/http-equiv="refresh"[^>]*url=([^">]+)/i)?.[1];
  return target ? target.replace(/&amp;/g, "&") : null;
}

export function candidateUsernames(
  platform: PlatformId,
  urls: string[],
  fallback: string,
): string[] {
  const found: string[] = [];
  for (const url of urls) {
    const value =
      platform === "github"
        ? githubUsernameFromUrl(url)
        : platform === "devto"
          ? devtoUsernameFromUrl(url)
          : platform === "hashnode"
            ? hashnodeUsernameFromUrl(url)
            : platform === "substack"
              ? substackUsernameFromUrl(url)
              : blueskyHandleFromUrl(url);
    if (value) {
      found.push(value);
    }
  }
  if (fallback) {
    found.push(fallback);
  }
  return [...new Set(found.map((value) => value.replace(/^@/, "")))];
}

function profileFromLinks(
  platform: PlatformId,
  username: string,
  profileUrl: string,
  urls: string[],
): PlatformProfile {
  return { platform, username, profileUrl, urls, xHandles: xHandlesFromUrls(urls) };
}
