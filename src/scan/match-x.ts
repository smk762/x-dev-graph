import type {
  GraphMatch,
  PlatformFlags,
  PlatformId,
  PlatformMatch,
  SourcePerson,
} from "../shared/types";
import {
  candidateUsernames,
  expandShortLink,
  lookupBluesky,
  lookupDevto,
  lookupGithub,
  lookupHashnode,
  lookupSubstack,
  lookupWebsite,
  type GithubProfile,
} from "./lookups";
import {
  extractUrls,
  githubUsernameFromUrl,
  looksLikePersonalSite,
  sameHandle,
  unique,
} from "./links";
import { PROOF_LABELS, proof } from "./proof";

export async function matchXPerson(
  person: SourcePerson,
  platforms: PlatformFlags,
): Promise<{ match: GraphMatch | null; collision: GraphMatch | null }> {
  const bioUrls: string[] = [];
  for (const url of unique([...(person.urls ?? []), ...extractUrls(person.bio)])) {
    const expanded = await expandShortLink(url);
    if (expanded && !bioUrls.includes(expanded)) {
      bioUrls.push(expanded);
    }
  }
  const confirmed: PlatformMatch[] = [];
  const collisions: PlatformMatch[] = [];

  const githubSeeds = unique(
    bioUrls
      .map(githubUsernameFromUrl)
      .filter((value): value is string => Boolean(value))
      .concat(platforms.github ? [person.handle] : []),
  );

  let githubProfile: GithubProfile | null = null;
  for (const username of githubSeeds) {
    const profile = await lookupGithub(username);
    if (!profile) {
      continue;
    }
    const linked = profile.xHandles.some((handle) => sameHandle(handle, person.handle));
    if (linked) {
      githubProfile = profile;
      if (platforms.github) {
        confirmed.push({
          platform: "github",
          username: profile.username,
          profileUrl: `https://github.com/${profile.username}`,
          proof: proof("direct_cross_link", PROOF_LABELS.linkedX, [
            person.profileUrl,
            `https://github.com/${profile.username}`,
          ]),
        });
      }
      break;
    }
    if (platforms.github && sameHandle(username, person.handle)) {
      collisions.push({
        platform: "github",
        username,
        profileUrl: `https://github.com/${username}`,
        proof: proof("direct_cross_link", "Username collision only", [
          `https://github.com/${username}`,
        ]),
      });
    }
  }

  const websiteUrls = unique(
    bioUrls.filter(looksLikePersonalSite).concat(githubProfile?.website ? [githubProfile.website] : []),
  );

  for (const site of websiteUrls) {
    const page = await lookupWebsite(site);
    if (!page) {
      continue;
    }
    if (!githubProfile) {
      for (const username of page.github) {
        const profile = await lookupGithub(username);
        if (
          profile &&
          (profile.xHandles.some((handle) => sameHandle(handle, person.handle)) ||
            page.xHandles.some((handle) => sameHandle(handle, person.handle)))
        ) {
          githubProfile = profile;
          if (platforms.github) {
            confirmed.push({
              platform: "github",
              username: profile.username,
              profileUrl: `https://github.com/${profile.username}`,
              proof: proof("website_hop", PROOF_LABELS.website, [
                person.profileUrl,
                site,
                `https://github.com/${profile.username}`,
              ]),
            });
          }
          break;
        }
      }
    }
  }

  const hopUrls = unique([
    ...bioUrls,
    ...(githubProfile?.urls ?? []),
    ...websiteUrls,
  ]);

  const enabled = (Object.keys(platforms) as PlatformId[]).filter(
    (id) => platforms[id] && id !== "github",
  );

  for (const platform of enabled) {
    const found = await matchPlatform(platform, person, hopUrls, githubProfile);
    if (found?.confirmed) {
      confirmed.push(found.match);
    } else if (found?.collision) {
      collisions.push(found.match);
    }
  }

  const match =
    confirmed.length > 0
      ? { source: person, platforms: dedupeMatches(confirmed) }
      : null;
  const collision =
    collisions.length > 0
      ? { source: person, platforms: dedupeMatches(collisions) }
      : null;
  return { match, collision };
}

async function matchPlatform(
  platform: PlatformId,
  person: SourcePerson,
  hopUrls: string[],
  githubProfile: GithubProfile | null,
): Promise<{ match: PlatformMatch; confirmed: boolean; collision: boolean } | null> {
  const candidates = candidateUsernames(platform, hopUrls, person.handle);

  for (const username of candidates) {
    if (platform === "devto") {
      const user = await lookupDevto(username);
      if (!user) {
        continue;
      }
      if (sameHandle(user.twitter_username, person.handle)) {
        return {
          confirmed: true,
          collision: false,
          match: {
            platform,
            username: user.username,
            profileUrl: `https://dev.to/${user.username}`,
            proof: proof("direct_cross_link", PROOF_LABELS.linkedX, [
              person.profileUrl,
              `https://dev.to/${user.username}`,
            ]),
          },
        };
      }
      if (
        githubProfile &&
        user.github_username &&
        sameHandle(user.github_username, githubProfile.username)
      ) {
        return {
          confirmed: true,
          collision: false,
          match: {
            platform,
            username: user.username,
            profileUrl: `https://dev.to/${user.username}`,
            proof: proof("github_hop", PROOF_LABELS.github, [
              person.profileUrl,
              `https://github.com/${githubProfile.username}`,
              `https://dev.to/${user.username}`,
            ]),
          },
        };
      }
      if (sameHandle(user.username, person.handle)) {
        return {
          confirmed: false,
          collision: true,
          match: {
            platform,
            username: user.username,
            profileUrl: `https://dev.to/${user.username}`,
            proof: proof("direct_cross_link", "Username collision only", [
              `https://dev.to/${user.username}`,
            ]),
          },
        };
      }
    }

    if (platform === "hashnode" || platform === "substack" || platform === "bluesky") {
      const profile =
        platform === "hashnode"
          ? await lookupHashnode(username)
          : platform === "substack"
            ? await lookupSubstack(username)
            : await lookupBluesky(username);
      if (!profile) {
        continue;
      }
      if (profile.xHandles.some((handle) => sameHandle(handle, person.handle))) {
        const hopped = hopUrls.some((url) =>
          url.toLowerCase().includes(profile.username.toLowerCase()),
        );
        return {
          confirmed: true,
          collision: false,
          match: {
            platform,
            username: profile.username,
            profileUrl: profile.profileUrl,
            proof: proof(
              hopped && !sameHandle(username, person.handle)
                ? "multi_hop"
                : "direct_cross_link",
              hopped && !sameHandle(username, person.handle)
                ? PROOF_LABELS.multiHop
                : PROOF_LABELS.linkedX,
              [person.profileUrl, profile.profileUrl],
            ),
          },
        };
      }
      if (sameHandle(profile.username.split(".")[0], person.handle)) {
        return {
          confirmed: false,
          collision: true,
          match: {
            platform,
            username: profile.username,
            profileUrl: profile.profileUrl,
            proof: proof("direct_cross_link", "Username collision only", [
              profile.profileUrl,
            ]),
          },
        };
      }
    }
  }

  return null;
}

function dedupeMatches(matches: PlatformMatch[]): PlatformMatch[] {
  const seen = new Set<string>();
  return matches.filter((match) => {
    const key = `${match.platform}:${match.username.toLowerCase()}`;
    if (seen.has(key)) {
      return false;
    }
    seen.add(key);
    return true;
  });
}
