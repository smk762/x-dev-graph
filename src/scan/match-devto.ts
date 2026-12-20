import type { GraphMatch, SourcePerson, XFollowing } from "../shared/types";
import { lookupDevto, lookupGithub, lookupWebsite } from "./lookups";
import { extractXHandles, sameHandle, unique } from "./links";
import { PROOF_LABELS, proof } from "./proof";

export async function resolveDevtoToX(
  person: SourcePerson,
  xFollowing: XFollowing,
): Promise<GraphMatch> {
  const user = await lookupDevto(person.handle);
  if (!user) {
    return {
      source: person,
      platforms: [],
      xHandle: null,
      alreadyFollowsOnX: null,
      unresolvedReason: "dev.to has no such profile, or it could not be reached.",
    };
  }

  if (user.twitter_username) {
    const xHandle = user.twitter_username.replace(/^@/, "");
    return confirmed(person, xHandle, xFollowing, {
      kind: "direct_cross_link",
      label: PROOF_LABELS.linkedX,
      evidence: [
        `https://dev.to/${user.username}`,
        `https://x.com/${xHandle}`,
      ],
    });
  }

  if (user.github_username) {
    const github = await lookupGithub(user.github_username);
    const handle = github?.ownXHandle;
    if (handle) {
      return confirmed(person, handle, xFollowing, {
        kind: "github_hop",
        label: PROOF_LABELS.github,
        evidence: [
          `https://dev.to/${user.username}`,
          `https://github.com/${user.github_username}`,
          `https://x.com/${handle}`,
        ],
      });
    }
  }

  if (user.website_url) {
    const site = await lookupWebsite(user.website_url);
    const fromSite = site?.ownXHandle;
    if (fromSite) {
      return confirmed(person, fromSite, xFollowing, {
        kind: "website_hop",
        label: PROOF_LABELS.website,
        evidence: [
          `https://dev.to/${user.username}`,
          user.website_url,
          `https://x.com/${fromSite}`,
        ],
      });
    }
    for (const githubUser of site?.github ?? []) {
      const github = await lookupGithub(githubUser);
      const handle = github?.ownXHandle;
      if (handle) {
        return confirmed(person, handle, xFollowing, {
          kind: "multi_hop",
          label: PROOF_LABELS.multiHop,
          evidence: [
            `https://dev.to/${user.username}`,
            user.website_url,
            `https://github.com/${githubUser}`,
            `https://x.com/${handle}`,
          ],
        });
      }
    }
  }

  const bioHandles = extractXHandles(user.summary);
  if (bioHandles[0]) {
    return confirmed(person, bioHandles[0], xFollowing, {
      kind: "direct_cross_link",
      label: PROOF_LABELS.linkedX,
      evidence: [`https://dev.to/${user.username}`, `https://x.com/${bioHandles[0]}`],
    });
  }

  return {
    source: person,
    platforms: [
      {
        platform: "devto",
        username: user.username,
        profileUrl: `https://dev.to/${user.username}`,
        proof: proof("direct_cross_link", "No X proof found", [
          `https://dev.to/${user.username}`,
        ]),
      },
    ],
    xHandle: null,
    alreadyFollowsOnX: null,
    unresolvedReason: "No linked X handle or verified hop",
  };
}

function confirmed(
  person: SourcePerson,
  xHandle: string,
  xFollowing: XFollowing,
  proofValue: GraphMatch["platforms"][number]["proof"],
): GraphMatch {
  const normalized = xHandle.replace(/^@/, "");
  return {
    source: person,
    platforms: [
      {
        platform: "devto",
        username: person.handle,
        profileUrl: `https://dev.to/${person.handle}`,
        proof: proofValue,
      },
    ],
    xHandle: normalized,
    alreadyFollowsOnX: followStatus(normalized, xFollowing),
    unresolvedReason: null,
  };
}

/** "Not followed" needs the whole list; a partial one can only confirm a follow. */
function followStatus(xHandle: string, following: XFollowing): boolean | null {
  if ([...following.handles].some((handle) => sameHandle(handle, xHandle))) {
    return true;
  }
  return following.complete ? false : null;
}

export function mergePeople(groups: SourcePerson[][]): SourcePerson[] {
  const map = new Map<string, SourcePerson>();
  for (const group of groups) {
    for (const person of group) {
      const key = person.handle.toLowerCase();
      const existing = map.get(key);
      if (!existing) {
        map.set(key, person);
        continue;
      }
      map.set(key, {
        ...existing,
        list: existing.list === person.list ? existing.list : "mutuals",
        urls: unique([...existing.urls, ...person.urls]),
      });
    }
  }
  return [...map.values()];
}
