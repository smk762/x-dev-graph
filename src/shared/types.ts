import type { PLATFORM_IDS } from "./constants";

export type PlatformId = (typeof PLATFORM_IDS)[number];

export type XSourceList = "mutuals" | "following";

export type ProofKind =
  | "direct_cross_link"
  | "website_hop"
  | "github_hop"
  | "multi_hop";

export type ScanKind = "x-to-dev" | "devto-to-x";

export type ScanStatus =
  | "idle"
  | "collecting"
  | "running"
  | "cancelling"
  | "cancelled"
  | "completed"
  | "error";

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

export interface SourcePerson {
  id: string;
  handle: string;
  name: string | null;
  bio: string | null;
  urls: string[];
  profileUrl: string;
  followsYou?: boolean;
  list?: "following" | "followers" | "mutuals";
}

export interface PlatformMatch {
  platform: PlatformId;
  username: string;
  profileUrl: string;
  proof: MatchProof;
  isNew?: boolean;
}

export interface GraphMatch {
  source: SourcePerson;
  platforms: PlatformMatch[];
  xHandle?: string | null;
  alreadyFollowsOnX?: boolean | null;
  unresolvedReason?: string | null;
}

export interface ScanProgress {
  phase: string;
  current: number;
  total: number;
  message: string;
}

export interface ActiveScan {
  id: string;
  kind: ScanKind;
  status: ScanStatus;
  startedAt: string;
  updatedAt: string;
  sourcePeople: SourcePerson[];
  cursor: number;
  matches: GraphMatch[];
  collisions: GraphMatch[];
  progress: ScanProgress;
  error: string | null;
  xFollowingHandles: string[];
}

export interface ScanSnapshot {
  id: string;
  kind: ScanKind;
  createdAt: string;
  sourceCount: number;
  matches: GraphMatch[];
  collisions: GraphMatch[];
}

export interface StoredState {
  schemaVersion: number;
  settings: Settings;
  lastOpenedAt: string | null;
  activeScan: ActiveScan | null;
  snapshots: ScanSnapshot[];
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

export interface CollectedList {
  people: SourcePerson[];
  pageUrl: string;
}

export type RuntimeMessage =
  | { type: "GET_SESSION_STATUS" }
  | { type: "SESSION_STATUS"; status: SessionStatus }
  | { type: "GET_PAGE_REPORT" }
  | { type: "PAGE_REPORT"; report: PageReport }
  | { type: "START_SCAN"; kind: ScanKind }
  | { type: "CANCEL_SCAN" }
  | { type: "RESUME_SCAN" }
  | { type: "COLLECT_X_LIST"; source: XSourceList }
  | { type: "COLLECT_DEVTO_LIST" }
  | { type: "COLLECTED_LIST"; list: CollectedList }
  | { type: "COLLECT_ERROR"; error: string }
  | { type: "SCAN_UPDATED" };
