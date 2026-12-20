import type { ScanKind } from "../shared/types";
import { devtoUsernameFromUrl, hostnameOf, pathParts, RESERVED_X } from "./links";

export type ProfileInput =
  | { ok: true; kind: ScanKind; handle: string }
  | { ok: false; error: string };

const X_HANDLE = /^[A-Za-z0-9_]{1,15}$/;
const DEVTO_HANDLE = /^[A-Za-z0-9_]{1,30}$/;

/** Accepts a handle, an @handle or a profile URL. A URL overrides the selected kind. */
export function parseProfileInput(raw: string, selected: ScanKind): ProfileInput {
  const value = raw.trim();
  if (!value) {
    return { ok: false, error: "Enter a handle or a profile URL." };
  }

  if (/[/.]/.test(value)) {
    const url = /^https?:\/\//i.test(value) ? value : `https://${value}`;
    const host = hostnameOf(url);
    if (host === "x.com" || host === "twitter.com" || host === "mobile.twitter.com") {
      const handle = pathParts(url)[0]?.replace(/^@/, "") ?? "";
      return X_HANDLE.test(handle) && !RESERVED_X.has(handle.toLowerCase())
        ? { ok: true, kind: "x-to-dev", handle }
        : { ok: false, error: "That X link does not point to a profile." };
    }
    if (host === "dev.to") {
      const handle = devtoUsernameFromUrl(url);
      return handle && DEVTO_HANDLE.test(handle)
        ? { ok: true, kind: "devto-to-x", handle }
        : { ok: false, error: "That dev.to link does not point to a profile." };
    }
    return { ok: false, error: "Use an X or dev.to profile link." };
  }

  const handle = value.replace(/^@/, "");
  const valid = selected === "x-to-dev" ? X_HANDLE : DEVTO_HANDLE;
  return valid.test(handle)
    ? { ok: true, kind: selected, handle }
    : {
        ok: false,
        error:
          selected === "x-to-dev"
            ? "X handles use up to 15 letters, numbers or underscores."
            : "dev.to usernames use only letters, numbers or underscores.",
      };
}
