import { describe, expect, it } from "vitest";
import {
  extractXHandles,
  githubUsernameFromUrl,
  looksLikePersonalSite,
  sameHandle,
} from "./links";
import { snapshotToCsv } from "./export";
import { markNewMatches } from "./diff";
import type { GraphMatch, ScanSnapshot } from "../shared/types";

describe("link extraction", () => {
  it("reads X handles from bios and profile URLs", () => {
    expect(
      extractXHandles("Find me at https://x.com/dragonhound3 or Twitter: @otherdev."),
    ).toEqual(["dragonhound3", "otherdev"]);
  });

  it("ignores handles that are not tied to X", () => {
    expect(
      extractXHandles(
        "@media @context, @alice.bsky.social, netflix.com/title, x.com/bob/status/1, x.com/intent/follow",
      ),
    ).toEqual([]);
  });

  it("does not treat a bare username as proof", () => {
    expect(sameHandle("alice", "bob")).toBe(false);
    expect(githubUsernameFromUrl("https://github.com/alice")).toBe("alice");
    expect(looksLikePersonalSite("https://alice.dev")).toBe(true);
    expect(looksLikePersonalSite("https://dev.to/alice")).toBe(false);
  });
});

describe("snapshots", () => {
  const match = (username: string): GraphMatch => ({
    source: {
      id: "a",
      handle: "a",
      name: "A",
      bio: null,
      urls: [],
      profileUrl: "https://x.com/a",
    },
    platforms: [
      {
        platform: "devto",
        username,
        profileUrl: `https://dev.to/${username}`,
        proof: {
          kind: "direct_cross_link",
          label: "Linked X handle",
          evidence: [],
        },
      },
    ],
  });

  it("marks profiles missing from the previous scan as new", () => {
    const previous: ScanSnapshot = {
      id: "1",
      kind: "x-to-dev",
      createdAt: "2026-01-01T00:00:00.000Z",
      sourceCount: 1,
      matches: [match("old")],
      collisions: [],
    };
    const next = markNewMatches("x-to-dev", [match("old"), match("fresh")], previous);
    expect(next[0]?.platforms[0]?.isNew).toBe(false);
    expect(next[1]?.platforms[0]?.isNew).toBe(true);
  });

  it("exports CSV with proof labels", () => {
    const csv = snapshotToCsv({
      id: "1",
      kind: "x-to-dev",
      createdAt: "2026-01-01T00:00:00.000Z",
      sourceCount: 1,
      matches: [match("alice")],
      collisions: [],
    });
    expect(csv).toContain("Linked X handle");
    expect(csv).toContain("alice");
  });
});
