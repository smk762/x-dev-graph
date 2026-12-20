import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import type { PlatformFlags, SourcePerson } from "../shared/types";
import { shortLinkTarget } from "./lookups";
import { resolveDevtoToX } from "./match-devto";
import { matchXPerson } from "./match-x";

vi.mock("../shared/constants", async (original) => ({
  ...(await original<typeof import("../shared/constants")>()),
  LOOKUP_DELAY_MS: 0,
}));

const NO_PLATFORMS: PlatformFlags = {
  devto: false,
  github: false,
  hashnode: false,
  substack: false,
  bluesky: false,
};
const NOBODY = { handles: new Set<string>(), complete: true };

let pages: Record<string, string>;

beforeEach(() => {
  pages = {};
  vi.stubGlobal("chrome", { permissions: { contains: async () => true } });
  vi.stubGlobal("fetch", async (url: string) =>
    url in pages ? new Response(pages[url]) : new Response("", { status: 404 }),
  );
});

afterEach(() => {
  vi.unstubAllGlobals();
});

function person(handle: string, urls: string[] = []): SourcePerson {
  return {
    id: handle,
    handle,
    name: null,
    bio: null,
    urls,
    profileUrl: `https://x.com/${handle}`,
  };
}

function devtoUser(fields: Record<string, string>): string {
  return JSON.stringify({
    username: "ali",
    twitter_username: null,
    github_username: null,
    website_url: null,
    summary: null,
    ...fields,
  });
}

const DEVTO_ALI = "https://dev.to/api/users/by_username?url=ali";

describe("X to developer platforms", () => {
  it("keeps a same-name GitHub account out of the confirmed matches", async () => {
    pages["https://github.com/torvalds"] =
      '<meta name="twitter:site" content="@github"><img alt="@torvalds">';
    const result = await matchXPerson(person("torvalds"), {
      ...NO_PLATFORMS,
      github: true,
    });
    expect(result.match).toBeNull();
    expect(result.collision?.platforms[0]?.username).toBe("torvalds");
  });

  it("confirms a GitHub account that links back", async () => {
    pages["https://github.com/alice"] = '<a rel="nofollow me" href="https://x.com/Alice">';
    const result = await matchXPerson(person("alice"), { ...NO_PLATFORMS, github: true });
    expect(result.match?.platforms[0]?.proof.label).toBe("Linked X handle");
  });

  it("follows a shortened bio link through a website to GitHub", async () => {
    pages["https://t.co/abc"] =
      '<meta http-equiv="refresh" content="0;URL=https://alice.dev/">';
    pages["https://alice.dev/"] =
      '<a href="https://x.com/alice">X</a><a href="https://github.com/al-codes">GitHub</a>';
    pages["https://github.com/al-codes"] = "<p>profile</p>";
    const result = await matchXPerson(person("alice", ["https://t.co/abc"]), {
      ...NO_PLATFORMS,
      github: true,
    });
    expect(result.match?.platforms[0]).toMatchObject({
      username: "al-codes",
      proof: { label: "Verified via website" },
    });
  });
});

describe("dev.to to X", () => {
  it("does not resolve to GitHub's own X account", async () => {
    pages[DEVTO_ALI] = devtoUser({ github_username: "torvalds" });
    pages["https://github.com/torvalds"] = '<meta name="twitter:site" content="@github">';
    expect((await resolveDevtoToX(person("ali"), NOBODY)).xHandle).toBeNull();
  });

  it("flags someone as not followed only when the whole list was read", async () => {
    pages[DEVTO_ALI] = devtoUser({ twitter_username: "alice" });
    const status = async (handles: string[], complete: boolean) =>
      (await resolveDevtoToX(person("ali"), { handles: new Set(handles), complete }))
        .alreadyFollowsOnX;
    expect(await status([], true)).toBe(false);
    expect(await status([], false)).toBeNull();
    expect(await status(["Alice"], false)).toBe(true);
  });
});

it("reads the target out of a t.co page", () => {
  expect(
    shortLinkTarget('<META http-equiv="refresh" content="0;URL=https://a.dev/?a=1&amp;b=2">'),
  ).toBe("https://a.dev/?a=1&b=2");
});
