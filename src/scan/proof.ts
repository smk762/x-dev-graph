import type { MatchProof, ProofKind } from "../shared/types";

export function proof(
  kind: ProofKind,
  label: string,
  evidence: string[],
): MatchProof {
  return { kind, label, evidence: evidence.filter(Boolean) };
}

export const PROOF_LABELS = {
  linkedX: "Linked X handle",
  github: "Verified via GitHub",
  website: "Verified via website",
  multiHop: "Verified via website and GitHub",
} as const;
