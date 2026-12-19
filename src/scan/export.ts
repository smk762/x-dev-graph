import type { GraphMatch, ScanSnapshot } from "../shared/types";

export function snapshotToJson(snapshot: ScanSnapshot): string {
  return JSON.stringify(snapshot, null, 2);
}

export function snapshotToCsv(snapshot: ScanSnapshot): string {
  const rows = [
    [
      "kind",
      "source_handle",
      "source_name",
      "platform",
      "platform_username",
      "profile_url",
      "proof",
      "x_handle",
      "already_follows_on_x",
      "is_new",
    ].join(","),
  ];

  for (const match of snapshot.matches) {
    if (match.platforms.length === 0) {
      rows.push(csvRow(snapshot, match, null));
      continue;
    }
    for (const platform of match.platforms) {
      rows.push(csvRow(snapshot, match, platform));
    }
  }
  return rows.join("\n");
}

function csvRow(
  snapshot: ScanSnapshot,
  match: GraphMatch,
  platform: GraphMatch["platforms"][number] | null,
): string {
  return [
    snapshot.kind,
    match.source.handle,
    match.source.name ?? "",
    platform?.platform ?? "",
    platform?.username ?? "",
    platform?.profileUrl ?? "",
    platform?.proof.label ?? match.unresolvedReason ?? "",
    match.xHandle ?? "",
    match.alreadyFollowsOnX == null ? "" : String(match.alreadyFollowsOnX),
    platform?.isNew ? "true" : "false",
  ]
    .map(csvEscape)
    .join(",");
}

function csvEscape(value: string): string {
  if (/[",\n]/.test(value)) {
    return `"${value.replace(/"/g, '""')}"`;
  }
  return value;
}

export function downloadText(filename: string, contents: string, type: string): void {
  const blob = new Blob([contents], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  URL.revokeObjectURL(url);
}
