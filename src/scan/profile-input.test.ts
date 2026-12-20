import { describe, expect, it } from "vitest";
import { parseProfileInput } from "./profile-input";

describe("profile search input", () => {
  it.each([
    ["@alice", "x-to-dev", "x-to-dev", "alice"],
    ["alice", "devto-to-x", "devto-to-x", "alice"],
    ["https://x.com/alice?s=20", "devto-to-x", "x-to-dev", "alice"],
    ["twitter.com/alice/status/1", "x-to-dev", "x-to-dev", "alice"],
    ["https://dev.to/alice", "x-to-dev", "devto-to-x", "alice"],
  ] as const)("accepts %s", (raw, selected, kind, handle) => {
    expect(parseProfileInput(raw, selected)).toEqual({ ok: true, kind, handle });
  });

  it.each([
    "",
    "not a handle",
    "handle_longer_than_fifteen",
    "https://x.com/home",
    "https://dev.to/t/webdev",
    "https://example.com/alice",
  ])("rejects %j", (raw) => {
    expect(parseProfileInput(raw, "x-to-dev").ok).toBe(false);
  });
});
