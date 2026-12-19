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
    void collectXList(message.source)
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
});

async function collectXList(source: XSourceList): Promise<CollectedList> {
  if (!/\/(following|verified_followers|followers)\/?$/.test(location.pathname)) {
    throw new Error("Open your X following list so the scan can read it.");
  }

  const people = new Map<string, SourcePerson>();
  let stableRounds = 0;

  for (let round = 0; round < 40 && stableRounds < 4; round += 1) {
    const before = people.size;
    for (const person of readVisiblePeople()) {
      if (source === "mutuals" && person.followsYou === false) {
        continue;
      }
      people.set(person.handle.toLowerCase(), {
        ...person,
        list: source,
      });
    }
    stableRounds = people.size === before ? stableRounds + 1 : 0;
    window.scrollTo(0, document.body.scrollHeight);
    await wait(700);
  }

  return { people: [...people.values()], pageUrl: location.href };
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
    const links = [...cell.querySelectorAll<HTMLAnchorElement>("a[href]")]
      .map((anchor) => anchor.href)
      .filter((href) => href.startsWith("http"));
    people.push({
      id: handle.toLowerCase(),
      handle,
      name: cell.querySelector("span")?.textContent?.trim() ?? null,
      bio: text,
      urls: links,
      profileUrl: `https://x.com/${handle}`,
      followsYou: /follows you/i.test(text),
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
