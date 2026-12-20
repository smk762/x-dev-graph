import {
  cancelScan,
  lookupProfile,
  requestSessionStatus,
  resumeScan,
  startScan,
} from "../shared/messages";
import { PLATFORMS } from "../shared/platforms";
import { markOpened, subscribeState, updateSettings } from "../shared/storage";
import type {
  GraphMatch,
  PlatformId,
  PlatformMatch,
  ProfileLookup,
  ScanKind,
  SessionStatus,
  StoredState,
  TabPresence,
  XSourceList,
} from "../shared/types";
import { parseProfileInput } from "../scan/profile-input";
import { downloadText, snapshotToCsv, snapshotToJson } from "../scan/export";
import { OPTIONAL_WEB_ORIGINS } from "../shared/constants";

type Surface = "popup" | "sidepanel";

export async function mountApp(root: HTMLElement, surface: Surface): Promise<void> {
  document.body.classList.add(surface);
  const state = await markOpened();
  root.replaceChildren(
    header(),
    sessionCard(),
    lookupCard(),
    scanCard(surface),
    settingsCard(),
    resultsCard(),
    footer(),
  );
  bind(root, surface);
  paintState(root, state);
  paintStatus(root, await safeStatus());

  subscribeState((next) => {
    paintState(root, next);
  });

  window.setInterval(() => {
    void safeStatus().then((status) => paintStatus(root, status));
  }, 2500);
}

async function safeStatus(): Promise<SessionStatus> {
  try {
    return await requestSessionStatus();
  } catch {
    return {
      x: emptyPresence(),
      devto: emptyPresence(),
    };
  }
}

function emptyPresence(): TabPresence {
  return {
    open: false,
    signedIn: false,
    handle: null,
    url: null,
    dashboardList: null,
  };
}

function header(): HTMLElement {
  const wrap = el("header", "header");
  const brand = el("div", "brand");
  const img = document.createElement("img");
  img.src = chrome.runtime.getURL("icons/icon-48.png");
  img.alt = "";
  const copy = document.createElement("div");
  const title = document.createElement("h1");
  title.textContent = "X Dev Graph";
  const subtitle = document.createElement("p");
  subtitle.textContent = "Local graph of your developer network";
  copy.append(title, subtitle);
  brand.append(img, copy);
  const badge = el("span", "badge");
  badge.textContent = "Read-only";
  wrap.append(brand, badge);
  return wrap;
}

function sessionCard(): HTMLElement {
  const card = el("section", "card");
  card.id = "session-card";
  card.append(heading("Signed-in sources"));
  card.append(statusRow("x", "X"), statusRow("devto", "dev.to"));
  const hint = el("p", "hint");
  hint.textContent =
    "Keep a signed-in X tab open. For the reverse scan, stay signed in on dev.to as well.";
  card.append(hint);
  return card;
}

function statusRow(id: "x" | "devto", label: string): HTMLElement {
  const row = el("div", "status-row");
  row.dataset.surface = id;
  const left = el("div", "status-label");
  const name = document.createElement("strong");
  name.textContent = label;
  const meta = document.createElement("span");
  meta.className = "muted";
  meta.dataset.role = "detail";
  left.append(name, meta);

  const right = el("div", "status-label");
  right.style.alignItems = "flex-end";
  const dot = el("span", "dot");
  dot.dataset.role = "dot";
  const pill = el("span", "pill");
  pill.dataset.role = "pill";
  right.append(dot, pill);
  row.append(left, right);
  return row;
}

function lookupCard(): HTMLElement {
  const card = el("section", "card");
  card.append(heading("Find one person"));

  const form = document.createElement("form");
  form.id = "lookup-form";
  form.className = "lookup-form";
  const select = document.createElement("select");
  select.id = "lookup-kind";
  select.setAttribute("aria-label", "Profile type");
  for (const [value, text] of [
    ["x-to-dev", "X"],
    ["devto-to-x", "dev.to"],
  ] as const) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = text;
    select.append(option);
  }
  const input = document.createElement("input");
  input.id = "lookup-input";
  input.type = "text";
  input.placeholder = "@handle or profile link";
  input.autocomplete = "off";
  input.spellcheck = false;
  input.setAttribute("aria-label", "Handle or profile link");
  const button = document.createElement("button");
  button.id = "lookup-submit";
  button.type = "submit";
  button.className = "primary";
  button.textContent = "Search";
  form.append(select, input, button);

  const status = el("p", "hint");
  status.id = "lookup-status";
  status.setAttribute("role", "status");
  const result = document.createElement("div");
  result.id = "lookup-result";
  card.append(form, status, result);
  return card;
}

function scanCard(surface: Surface): HTMLElement {
  const card = el("section", "card");
  card.append(heading("Scanners"));
  card.append(
    scanRow(
      "x-to-dev",
      "X → Dev platforms",
      "Reads mutuals or following from X, then keeps only proof-backed matches.",
    ),
    scanRow(
      "devto-to-x",
      "dev.to → X",
      "Reads your dev.to following and followers, then resolves X handles.",
    ),
  );

  const progress = el("p", "hint");
  progress.id = "scan-progress";
  card.append(progress);

  const actions = el("div", "actions");
  const cancel = document.createElement("button");
  cancel.id = "cancel-scan";
  cancel.type = "button";
  cancel.textContent = "Cancel";
  const resume = document.createElement("button");
  resume.id = "resume-scan";
  resume.type = "button";
  resume.textContent = "Resume";
  actions.append(cancel, resume);
  if (surface === "popup") {
    const openPanel = document.createElement("button");
    openPanel.className = "primary";
    openPanel.id = "open-panel";
    openPanel.type = "button";
    openPanel.textContent = "Open side panel";
    actions.append(openPanel);
  }
  card.append(actions);
  return card;
}

function scanRow(kind: ScanKind, title: string, copy: string): HTMLElement {
  const row = el("div", "scan-row");
  const text = el("div", "scan-copy");
  const strong = document.createElement("strong");
  strong.textContent = title;
  const hint = el("span", "hint");
  hint.textContent = copy;
  text.append(strong, hint);
  const button = document.createElement("button");
  button.type = "button";
  button.className = "primary";
  button.dataset.scan = kind;
  button.textContent = "Scan";
  row.append(text, button);
  return row;
}

function settingsCard(): HTMLElement {
  const card = el("section", "card");
  card.append(heading("Settings"));

  const field = el("div", "field");
  const label = document.createElement("label");
  label.htmlFor = "x-source";
  label.textContent = "X source list";
  const select = document.createElement("select");
  select.id = "x-source";
  for (const [value, text] of [
    ["mutuals", "Mutuals"],
    ["following", "Following"],
  ] as const) {
    const option = document.createElement("option");
    option.value = value;
    option.textContent = text;
    select.append(option);
  }
  field.append(label, select);
  card.append(field);

  for (const platform of PLATFORMS) {
    const row = el("div", "platform-row");
    const lab = document.createElement("label");
    const input = document.createElement("input");
    input.type = "checkbox";
    input.dataset.platform = platform.id;
    const span = document.createElement("span");
    span.textContent = platform.label;
    lab.append(input, span);
    row.append(lab);
    card.append(row);
  }

  return card;
}

function resultsCard(): HTMLElement {
  const card = el("section", "card");
  card.append(heading("Matches"));
  const list = document.createElement("div");
  list.id = "match-list";
  card.append(list);

  const actions = el("div", "actions");
  const json = document.createElement("button");
  json.id = "export-json";
  json.type = "button";
  json.textContent = "Export JSON";
  const csv = document.createElement("button");
  csv.id = "export-csv";
  csv.type = "button";
  csv.textContent = "Export CSV";
  actions.append(json, csv);
  card.append(actions);
  return card;
}

function footer(): HTMLElement {
  const node = el("p", "footer");
  node.id = "footer";
  return node;
}

function paintStatus(root: HTMLElement, status: SessionStatus): void {
  paintPresence(root, "x", status.x, xDetail(status.x));
  paintPresence(root, "devto", status.devto, devtoDetail(status.devto));
}

function paintPresence(
  root: HTMLElement,
  surface: "x" | "devto",
  presence: TabPresence,
  detail: string,
): void {
  const row = root.querySelector(`[data-surface="${surface}"]`);
  if (!row) {
    return;
  }
  const meta = row.querySelector<HTMLElement>("[data-role='detail']");
  const dot = row.querySelector<HTMLElement>("[data-role='dot']");
  const pill = row.querySelector<HTMLElement>("[data-role='pill']");
  if (meta) {
    meta.className = presence.handle ? "handle" : "muted";
    meta.textContent = detail;
  }
  const tone = presence.signedIn ? "ok" : presence.open ? "warn" : "";
  if (dot) {
    dot.className = `dot ${tone}`.trim();
  }
  if (pill) {
    pill.className = `pill ${tone}`.trim();
    pill.textContent = presence.signedIn
      ? "Ready"
      : presence.open
        ? "Open"
        : "Missing";
  }
}

function paintState(root: HTMLElement, state: StoredState): void {
  const select = root.querySelector<HTMLSelectElement>("#x-source");
  if (select && select.value !== state.settings.xSource) {
    select.value = state.settings.xSource;
  }

  for (const input of root.querySelectorAll<HTMLInputElement>(
    "input[data-platform]",
  )) {
    const id = input.dataset.platform as PlatformId;
    input.checked = state.settings.platforms[id];
  }

  const scan = state.activeScan;
  const busy = scan?.status === "collecting" || scan?.status === "running";
  for (const button of root.querySelectorAll<HTMLButtonElement>("button[data-scan]")) {
    button.disabled = Boolean(busy);
  }
  const cancel = root.querySelector<HTMLButtonElement>("#cancel-scan");
  const resume = root.querySelector<HTMLButtonElement>("#resume-scan");
  if (cancel) {
    cancel.disabled = !busy;
  }
  if (resume) {
    resume.disabled = !(scan?.status === "cancelled" || scan?.status === "error");
  }

  const progress = root.querySelector("#scan-progress");
  if (progress) {
    progress.textContent =
      scan?.error ??
      scan?.progress.message ??
      "Start a scan after the source tabs are ready.";
  }

  paintLookup(root, state.lookup);
  paintMatches(root, state);

  const footerNode = root.querySelector("#footer");
  if (footerNode) {
    const opened = state.lastOpenedAt
      ? `Last opened ${new Date(state.lastOpenedAt).toLocaleString()}. `
      : "";
    footerNode.textContent = `${opened}All data stays in chrome.storage.local on this device. Zero telemetry.`;
  }
}

function paintLookup(root: HTMLElement, lookup: ProfileLookup | null): void {
  const status = root.querySelector("#lookup-status");
  const result = root.querySelector("#lookup-result");
  const button = root.querySelector<HTMLButtonElement>("#lookup-submit");
  if (!status || !result || !button) {
    return;
  }
  button.disabled = lookup?.status === "running";
  result.replaceChildren();
  if (!lookup) {
    status.textContent =
      "Check a single profile without running a full scan. X profiles open briefly in a background tab.";
    return;
  }

  const name =
    lookup.kind === "x-to-dev" ? `@${lookup.handle} on X` : `${lookup.handle} on dev.to`;
  if (lookup.status === "running") {
    status.textContent = `Searching for ${name}…`;
    return;
  }
  if (lookup.status === "error") {
    status.textContent = lookup.error ?? "Search failed.";
    return;
  }

  status.textContent = [
    lookup.match ? `Found proof for ${name}.` : `No proven match for ${name}.`,
    lookup.note,
  ]
    .filter(Boolean)
    .join(" ");
  if (lookup.match) {
    result.append(matchRow(lookup.match, lookup.kind));
  }
  if (lookup.collision) {
    const caption = el("p", "hint");
    caption.textContent = "Same username, but nothing proves it is the same person:";
    result.append(caption, ...lookup.collision.platforms.map(platformLine));
  }
}

function paintMatches(root: HTMLElement, state: StoredState): void {
  const list = root.querySelector("#match-list");
  if (!list) {
    return;
  }
  const snapshot = state.snapshots[0];
  const matches = snapshot?.matches ?? state.activeScan?.matches ?? [];
  list.replaceChildren();
  if (matches.length === 0) {
    const empty = el("div", "empty");
    empty.textContent =
      "No confirmed matches yet. Username collisions stay out of this list unless a proof signal is present.";
    list.append(empty);
    return;
  }

  if (snapshot?.warning) {
    const warning = el("p", "hint warning");
    warning.textContent = snapshot.warning;
    list.append(warning);
  }

  for (const match of matches) {
    list.append(matchRow(match, snapshot?.kind ?? state.activeScan?.kind ?? "x-to-dev"));
  }
}

function matchRow(match: GraphMatch, kind: ScanKind): HTMLElement {
  const row = el("article", "match");
  const title = document.createElement("strong");
  if (kind === "devto-to-x") {
    title.append(
      `${match.source.handle} → `,
      match.xHandle
        ? profileLink(`@${match.xHandle}`, `https://x.com/${match.xHandle}`)
        : "unresolved",
    );
  } else {
    title.append(profileLink(`@${match.source.handle}`, match.source.profileUrl));
  }
  row.append(title);

  if (kind === "devto-to-x" && match.alreadyFollowsOnX === false) {
    const flag = el("span", "flag");
    flag.textContent = "Not followed on X";
    row.append(flag);
  }

  row.append(...match.platforms.map(platformLine));
  return row;
}

function platformLine(platform: PlatformMatch): HTMLElement {
  const line = el("div", "match-line");
  const label = document.createElement("span");
  label.append(
    `${platform.platform}: `,
    profileLink(platform.username, platform.profileUrl),
  );
  const proof = el("span", platform.isNew ? "proof new" : "proof");
  proof.textContent = platform.isNew
    ? `${platform.proof.label} · new`
    : platform.proof.label;
  line.append(label, proof);
  return line;
}

function profileLink(text: string, href: string): HTMLAnchorElement {
  const link = document.createElement("a");
  link.textContent = text;
  link.href = href;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  return link;
}

function xDetail(presence: TabPresence): string {
  if (!presence.open) {
    return "Tab not open";
  }
  if (presence.signedIn) {
    return presence.handle ? `Signed in as @${presence.handle}` : "Signed in";
  }
  return "Tab open, sign-in not detected";
}

function devtoDetail(presence: TabPresence): string {
  if (!presence.open) {
    return "Tab not open";
  }
  if (presence.dashboardList === "following_users") {
    return "On following list";
  }
  if (presence.dashboardList === "user_followers") {
    return "On followers list";
  }
  if (presence.signedIn) {
    return presence.handle ? `Signed in as ${presence.handle}` : "Signed in";
  }
  return "Tab open, sign-in not detected";
}

function bind(root: HTMLElement, surface: Surface): void {
  const select = root.querySelector<HTMLSelectElement>("#x-source");
  select?.addEventListener("change", () => {
    void updateSettings({ xSource: select.value as XSourceList });
  });

  for (const input of root.querySelectorAll<HTMLInputElement>(
    "input[data-platform]",
  )) {
    input.addEventListener("change", () => {
      const id = input.dataset.platform as PlatformId;
      const platforms: Partial<StoredState["settings"]["platforms"]> = {};
      platforms[id] = input.checked;
      void updateSettings({ platforms });
    });
  }

  for (const button of root.querySelectorAll<HTMLButtonElement>("button[data-scan]")) {
    button.addEventListener("click", () => {
      const kind = button.dataset.scan as ScanKind;
      void beginScan(kind, surface);
    });
  }

  root.querySelector("#lookup-form")?.addEventListener("submit", (event) => {
    event.preventDefault();
    void beginLookup(root, surface);
  });
  root.querySelector("#cancel-scan")?.addEventListener("click", () => {
    void cancelScan();
  });
  root.querySelector("#resume-scan")?.addEventListener("click", () => {
    void resumeScan();
  });
  root.querySelector("#export-json")?.addEventListener("click", () => {
    void exportLatest("json");
  });
  root.querySelector("#export-csv")?.addEventListener("click", () => {
    void exportLatest("csv");
  });

  if (surface === "popup") {
    root.querySelector("#open-panel")?.addEventListener("click", () => {
      void openSidePanel();
    });
  }
}

async function beginScan(kind: ScanKind, surface: Surface): Promise<void> {
  await offerWebsiteAccess(surface);
  await startScan(kind);
}

async function beginLookup(root: HTMLElement, surface: Surface): Promise<void> {
  const input = root.querySelector<HTMLInputElement>("#lookup-input");
  const select = root.querySelector<HTMLSelectElement>("#lookup-kind");
  const status = root.querySelector("#lookup-status");
  if (!input || !select || !status) {
    return;
  }
  const parsed = parseProfileInput(input.value, select.value as ScanKind);
  if (!parsed.ok) {
    status.textContent = parsed.error;
    return;
  }
  select.value = parsed.kind;
  await offerWebsiteAccess(surface);
  await lookupProfile(parsed.kind, parsed.handle);
}

/** Chrome closes the popup when a permission prompt opens, which would drop the click. */
async function offerWebsiteAccess(surface: Surface): Promise<void> {
  if (surface === "sidepanel") {
    await chrome.permissions.request({ origins: [...OPTIONAL_WEB_ORIGINS] });
  }
}

async function exportLatest(format: "json" | "csv"): Promise<void> {
  const { getState } = await import("../shared/storage");
  const state = await getState();
  const snapshot = state.snapshots[0];
  if (!snapshot) {
    return;
  }
  if (format === "json") {
    downloadText(`x-dev-graph-${snapshot.kind}.json`, snapshotToJson(snapshot), "application/json");
    return;
  }
  downloadText(`x-dev-graph-${snapshot.kind}.csv`, snapshotToCsv(snapshot), "text/csv");
}

async function openSidePanel(): Promise<void> {
  const current = await chrome.windows.getCurrent();
  if (current.id === undefined) {
    return;
  }
  await chrome.sidePanel.open({ windowId: current.id });
  window.close();
}

function heading(text: string): HTMLElement {
  const h2 = document.createElement("h2");
  h2.textContent = text;
  return h2;
}

function el(tag: string, className: string): HTMLElement {
  const node = document.createElement(tag);
  node.className = className;
  return node;
}
