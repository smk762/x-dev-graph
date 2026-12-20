import { isRuntimeMessage } from "../shared/messages";
import type {
  CollectedList,
  PageReport,
  RuntimeMessage,
  SourcePerson,
  XSourceList,
} from "../shared/types";

function readHandle(): string | null {
  const profileLink = document.querySelector<HTMLAnchorElement>(
    'a[data-testid="AppTabBar_Profile_Link"]',
  );
  const href = profileLink?.getAttribute("href");
  if (href) {
    const handle = href.split("/").filter(Boolean)[0];
    if (handle) {
      return handle;
    }
  }

  const accountButton = document.querySelector(
    '[data-testid="SideNav_AccountSwitcher_Button"]',
  );
  const label = accountButton?.textContent ?? "";
  const match = label.match(/@([A-Za-z0-9_]{1,15})/);
  return match?.[1] ?? null;
}

function collectReport(): PageReport {
  const handle = readHandle();
  const signedIn = Boolean(
    handle ||
      document.querySelector('[data-testid="SideNav_AccountSwitcher_Button"]') ||
      document.querySelector('[data-testid="AppTabBar_Profile_Link"]'),
  );

  return {
    surface: "x",
    url: location.href,
    signedIn,
    handle,
    dashboardList: null,
  };
}

function publish(): void {
  const message: RuntimeMessage = {
    type: "PAGE_REPORT",
    report: collectReport(),
  };
  void chrome.runtime.sendMessage(message);
}

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (!isRuntimeMessage(message)) {
    return;
  }
  if (message.type === "GET_PAGE_REPORT") {
    sendResponse({
      type: "PAGE_REPORT",
      report: collectReport(),
    } satisfies RuntimeMessage);
    return;
  }
  if (message.type === "COLLECT_X_LIST") {
    void collectXList(message.source, message.owner)
      .then((list) => {
        sendResponse({ type: "COLLECTED_LIST", list } satisfies RuntimeMessage);
      })
      .catch((error: unknown) => {
        sendResponse({
          type: "COLLECT_ERROR",
          error: error instanceof Error ? error.message : "Could not read the X list.",
        } satisfies RuntimeMessage);
      });
    return true;
  }
  if (message.type === "COLLECT_X_PROFILE") {
    void collectXProfile(message.handle)
      .then((person) => {
        sendResponse({ type: "COLLECTED_PROFILE", person } satisfies RuntimeMessage);
      })
      .catch((error: unknown) => {
        sendResponse({
          type: "COLLECT_ERROR",
          error:
            error instanceof Error ? error.message : "The X profile could not be read.",
        } satisfies RuntimeMessage);
      });
    return true;
  }
});

// Chrome ends the service worker if one message takes five minutes to answer.
const LIST_DEADLINE_MS = 240_000;
const FIRST_ROW_TIMEOUT_MS = 15_000;
const PROFILE_TIMEOUT_MS = 15_000;

async function collectXList(
  source: XSourceList,
  owner: string,
): Promise<CollectedList> {
  const [pageOwner, page] = location.pathname.split("/").filter(Boolean);
  if (pageOwner?.toLowerCase() !== owner.toLowerCase() || page !== "following") {
    throw new Error("X did not open your following list. Open it and try again.");
  }

  const people = new Map<string, SourcePerson>();
  const seen = new Set<string>();
  const startedAt = Date.now();
  let stableRounds = 0;

  while (stableRounds < 4 && Date.now() - startedAt < LIST_DEADLINE_MS) {
    const before = seen.size;
    for (const person of readVisiblePeople()) {
      const key = person.handle.toLowerCase();
      seen.add(key);
      if (source === "mutuals" && !person.followsYou) {
        continue;
      }
      people.set(key, { ...person, list: source });
    }
    if (seen.size > before || isLoading()) {
      stableRounds = 0;
    } else if (seen.size > 0 || Date.now() - startedAt > FIRST_ROW_TIMEOUT_MS) {
      stableRounds += 1;
    }
    window.scrollTo(0, document.body.scrollHeight);
    await wait(700);
  }

  return {
    people: [...people.values()],
    pageUrl: location.href,
    complete: seen.size > 0 && stableRounds >= 4,
  };
}

function isLoading(): boolean {
  return Boolean(
    document.querySelector('[data-testid="primaryColumn"] [role="progressbar"]'),
  );
}

async function collectXProfile(handle: string): Promise<SourcePerson> {
  const startedAt = Date.now();
  while (Date.now() - startedAt < PROFILE_TIMEOUT_MS) {
    const nameBlock = document.querySelector<HTMLElement>('[data-testid="UserName"]');
    const shown = nameBlock?.textContent?.toLowerCase() ?? "";
    if (nameBlock && shown.includes(`@${handle.toLowerCase()}`)) {
      // The bio and website render just after the name.
      await wait(500);
      const bio = document.querySelector<HTMLElement>('[data-testid="UserDescription"]');
      const website = document.querySelector<HTMLElement>('[data-testid="UserUrl"]');
      return {
        id: handle.toLowerCase(),
        handle,
        name: nameBlock.querySelector("span")?.textContent?.trim() || null,
        bio: bio?.textContent?.trim() || null,
        urls: [...linksIn(bio), ...linksIn(website)],
        profileUrl: `https://x.com/${handle}`,
      };
    }
    if (document.querySelector('[data-testid="emptyState"]')) {
      throw new Error(`X shows no readable profile for @${handle}.`);
    }
    await wait(300);
  }
  throw new Error("The X profile did not load.");
}

/** The website block can itself be the anchor. */
function linksIn(node: HTMLElement | null): string[] {
  if (!node) {
    return [];
  }
  const anchors = [...node.querySelectorAll<HTMLAnchorElement>("a[href]")];
  if (node instanceof HTMLAnchorElement) {
    anchors.push(node);
  }
  return anchors.map((anchor) => anchor.href).filter((href) => href.startsWith("http"));
}

function readVisiblePeople(): SourcePerson[] {
  const cells = [
    ...document.querySelectorAll<HTMLElement>('[data-testid="UserCell"]'),
  ];
  const people: SourcePerson[] = [];

  for (const cell of cells) {
    const handle = readCellHandle(cell);
    if (!handle) {
      continue;
    }
    const text = cell.innerText ?? "";
    people.push({
      id: handle.toLowerCase(),
      handle,
      name: cell.querySelector("span")?.textContent?.trim() ?? null,
      bio: text,
      urls: linksIn(cell),
      profileUrl: `https://x.com/${handle}`,
      followsYou:
        cell.querySelector('[data-testid="userFollowIndicator"]') !== null ||
        /follows you/i.test(text),
    });
  }
  return people;
}

function readCellHandle(cell: HTMLElement): string | null {
  const at = [...cell.querySelectorAll("span")]
    .map((span) => span.textContent?.trim() ?? "")
    .find((value) => /^@[A-Za-z0-9_]{1,15}$/.test(value));
  if (at) {
    return at.slice(1);
  }
  const link = cell.querySelector<HTMLAnchorElement>('a[href^="/"]');
  const handle = link?.getAttribute("href")?.split("/").filter(Boolean)[0];
  return handle && /^[A-Za-z0-9_]{1,15}$/.test(handle) ? handle : null;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

publish();

let timer: number | undefined;
const observer = new MutationObserver(() => {
  window.clearTimeout(timer);
  timer = window.setTimeout(publish, 400);
});
observer.observe(document.documentElement, { childList: true, subtree: true });
