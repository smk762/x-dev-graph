import { requestSessionStatus } from "../shared/messages";
import { PLATFORMS } from "../shared/platforms";
import { markOpened, subscribeState, updateSettings } from "../shared/storage";
import type {
  PlatformId,
  SessionStatus,
  StoredState,
  TabPresence,
  XSourceList,
} from "../shared/types";

type Surface = "popup" | "sidepanel";

export async function mountApp(root: HTMLElement, surface: Surface): Promise<void> {
  document.body.classList.add(surface);
  const state = await markOpened();
  root.replaceChildren(
    header(),
    sessionCard(),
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
    "Open a signed-in X tab and your dev.to dashboard so later scans can read mutuals, following, and followers from the page.";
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

function scanCard(surface: Surface): HTMLElement {
  const card = el("section", "card");
  card.append(heading("Scanners"));
  card.append(
    scanRow(
      "X → Dev platforms",
      "Milestone 2 reads mutuals or following from X, then verifies matches.",
    ),
    scanRow(
      "dev.to → X",
      "Milestone 3 reads your dev.to following and followers, then resolves X handles.",
    ),
  );

  if (surface === "popup") {
    const actions = el("div", "actions");
    const openPanel = document.createElement("button");
    openPanel.className = "primary";
    openPanel.id = "open-panel";
    openPanel.type = "button";
    openPanel.textContent = "Open side panel";
    actions.append(openPanel);
    card.append(actions);
  }

  return card;
}

function scanRow(title: string, copy: string): HTMLElement {
  const row = el("div", "scan-row");
  const text = el("div", "scan-copy");
  const strong = document.createElement("strong");
  strong.textContent = title;
  const hint = el("span", "hint");
  hint.textContent = copy;
  text.append(strong, hint);
  const button = document.createElement("button");
  button.type = "button";
  button.disabled = true;
  button.textContent = "Soon";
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
  const empty = el("div", "empty");
  empty.textContent =
    "No scan yet. Confirmed matches will appear here with the proof that linked the profiles, such as a linked X handle or a GitHub hop.";
  card.append(empty);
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

  const footerNode = root.querySelector("#footer");
  if (footerNode) {
    const opened = state.lastOpenedAt
      ? `Last opened ${new Date(state.lastOpenedAt).toLocaleString()}. `
      : "";
    footerNode.textContent = `${opened}All data stays in chrome.storage.local on this device. Zero telemetry.`;
  }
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

  if (surface === "popup") {
    root.querySelector("#open-panel")?.addEventListener("click", () => {
      void openSidePanel();
    });
  }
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
