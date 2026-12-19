import type { GraphMatch, ScanKind, ScanSnapshot } from "../shared/types";

export function markNewMatches(
  kind: ScanKind,
  matches: GraphMatch[],
  previous: ScanSnapshot | undefined,
): GraphMatch[] {
  if (!previous || previous.kind !== kind) {
    return matches.map((match) => ({
      ...match,
      platforms: match.platforms.map((platform) => ({ ...platform, isNew: true })),
    }));
  }

  const seen = new Set(
    previous.matches.flatMap((match) =>
      match.platforms.map(
        (platform) =>
          `${match.source.handle.toLowerCase()}:${platform.platform}:${platform.username.toLowerCase()}`,
      ),
    ),
  );

  return matches.map((match) => ({
    ...match,
    platforms: match.platforms.map((platform) => ({
      ...platform,
      isNew: !seen.has(
        `${match.source.handle.toLowerCase()}:${platform.platform}:${platform.username.toLowerCase()}`,
      ),
    })),
  }));
}

export function latestSnapshot(
  snapshots: ScanSnapshot[],
  kind: ScanKind,
): ScanSnapshot | undefined {
  return snapshots.find((snapshot) => snapshot.kind === kind);
}
