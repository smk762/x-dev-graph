import type { PlatformFlags, PlatformId } from "./types";

export interface PlatformMeta {
  id: PlatformId;
  label: string;
  hostHint: string;
}

export const PLATFORMS: PlatformMeta[] = [
  { id: "devto", label: "dev.to", hostHint: "dev.to" },
  { id: "github", label: "GitHub", hostHint: "github.com" },
  { id: "hashnode", label: "Hashnode", hostHint: "hashnode.com" },
  { id: "substack", label: "Substack", hostHint: "substack.com" },
  { id: "bluesky", label: "Bluesky", hostHint: "bsky.app" },
];

export const DEFAULT_PLATFORMS: PlatformFlags = {
  devto: true,
  github: true,
  hashnode: true,
  substack: true,
  bluesky: true,
};

export function enabledPlatforms(flags: PlatformFlags): PlatformMeta[] {
  return PLATFORMS.filter((platform) => flags[platform.id]);
}
