import type { PlatformId } from "../shared/types";
import { canFetchOrigin, fetchJson, fetchText } from "./http";
import {
  blueskyHandleFromUrl,
  extractUrls,
  extractXHandles,
  githubUsernameFromUrl,
  hashnodeUsernameFromUrl,
  substackUsernameFromUrl,
} from "./links";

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
  html: string;
  readme: string | null;
  urls: string[];
  xHandles: string[];
  website: string | null;
}

export interface PlatformProfile {
  platform: PlatformId;
  username: string;
  profileUrl: string;
  text: string;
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

  const blob = `${html}\n${readme ?? ""}`;
  const urls = extractUrls(blob);
  const websiteMatch = html.match(
    /itemprop="url"[^>]*href="(https?:\/\/[^"]+)"/i,
  );

  return {
    username,
    html,
    readme,
    urls,
    xHandles: extractXHandles(blob),
    website: websiteMatch?.[1] ?? null,
  };
}

export async function lookupHashnode(username: string): Promise<PlatformProfile | null> {
  const profileUrl = `https://hashnode.com/@${encodeURIComponent(username)}`;
  const html = await fetchText(profileUrl);
  if (!html) {
    return null;
  }
  return profileFromHtml("hashnode", username, profileUrl, html);
}

export async function lookupSubstack(username: string): Promise<PlatformProfile | null> {
  const candidates = [
    `https://substack.com/@${encodeURIComponent(username)}`,
    `https://${encodeURIComponent(username)}.substack.com`,
  ];
  for (const profileUrl of candidates) {
    const html = await fetchText(profileUrl);
    if (html) {
      return profileFromHtml("substack", username, profileUrl, html);
    }
  }
  return null;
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
    text,
    urls: extractUrls(text),
    xHandles: extractXHandles(text),
  };
}

export async function lookupWebsite(url: string): Promise<{
  url: string;
  text: string;
  urls: string[];
  xHandles: string[];
  github: string[];
} | null> {
  if (!(await canFetchOrigin(url))) {
    return null;
  }
  const text = await fetchText(url);
  if (!text) {
    return null;
  }
  const urls = extractUrls(text);
  return {
    url,
    text,
    urls,
    xHandles: extractXHandles(text),
    github: urls
      .map(githubUsernameFromUrl)
      .filter((value): value is string => Boolean(value)),
  };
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
          ? url.includes("dev.to/")
            ? url.split("dev.to/")[1]?.split(/[/?#]/)[0] ?? null
            : null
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

function profileFromHtml(
  platform: PlatformId,
  username: string,
  profileUrl: string,
  html: string,
): PlatformProfile {
  return {
    platform,
    username,
    profileUrl,
    text: html,
    urls: extractUrls(html),
    xHandles: extractXHandles(html),
  };
}
