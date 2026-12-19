import type { PLATFORM_IDS } from "./constants";

export type PlatformId = (typeof PLATFORM_IDS)[number];

export type XSourceList = "mutuals" | "following";

export type ProofKind =
  | "direct_cross_link"
  | "website_hop"
  | "github_hop"
  | "multi_hop";

export interface MatchProof {
  kind: ProofKind;
  label: string;
  evidence: string[];
}

export interface PlatformFlags {
  devto: boolean;
  github: boolean;
  hashnode: boolean;
  substack: boolean;
  bluesky: boolean;
}

export interface Settings {
  xSource: XSourceList;
  platforms: PlatformFlags;
}

export interface StoredState {
  schemaVersion: number;
  settings: Settings;
  lastOpenedAt: string | null;
}

export type SurfaceKind = "x" | "devto";

export interface PageReport {
  surface: SurfaceKind;
  url: string;
  signedIn: boolean;
  handle: string | null;
  dashboardList: "following_users" | "user_followers" | null;
}

export interface TabPresence {
  open: boolean;
  signedIn: boolean;
  handle: string | null;
  url: string | null;
  dashboardList: PageReport["dashboardList"];
}

export interface SessionStatus {
  x: TabPresence;
  devto: TabPresence;
}

export type RuntimeMessage =
  | { type: "GET_SESSION_STATUS" }
  | { type: "SESSION_STATUS"; status: SessionStatus }
  | { type: "GET_PAGE_REPORT" }
  | { type: "PAGE_REPORT"; report: PageReport };
