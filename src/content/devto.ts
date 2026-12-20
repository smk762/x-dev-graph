import { isRuntimeMessage } from "../shared/messages";
import type {
  CollectedList,
  PageReport,
  RuntimeMessage,
  SourcePerson,
} from "../shared/types";
import { dashboardListFromUrl } from "../shared/urls";

function readHandle(): string | null {
  const profileLink = document.querySelector<HTMLAnchorElement>(
    "#navigation-butt-profile, a[href^='/'][data-testid='profile-preview-card']",
  );
  const href =
    profileLink?.getAttribute("href") ??
    document
      .querySelector<HTMLAnchorElement>("header a[href^='/'] img")
      ?.closest("a")
      ?.getAttribute("href");

  if (!href) {
    const usernameMeta = document
      .querySelector("body")
      ?.getAttribute("data-user-username");
    return usernameMeta || null;
  }

  const handle = href.split("/").filter(Boolean)[0];
  if (!handle || handle === "dashboard" || handle === "enter") {
    return document.body?.getAttribute("data-user") ?? null;
  }
  return handle;
}

function collectReport(): PageReport {
  const signedIn = Boolean(
    document.querySelector("#navigation-butt-profile") ||
      document.querySelector("a[href='/dashboard']") ||
      document.body?.classList.contains("logged-in") ||
      document.querySelector("[data-user]"),
  );

  return {
    surface: "devto",
    url: location.href,
    signedIn,
    handle: signedIn ? readHandle() : null,
    dashboardList: dashboardListFromUrl(location.href),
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
  if (message.type === "COLLECT_DEVTO_LIST") {
    void collectDevtoList()
      .then((list) => {
        sendResponse({ type: "COLLECTED_LIST", list } satisfies RuntimeMessage);
      })
      .catch((error: unknown) => {
        sendResponse({
          type: "COLLECT_ERROR",
          error:
            error instanceof Error
              ? error.message
              : "Could not read the dev.to dashboard list.",
        } satisfies RuntimeMessage);
      });
    return true;
  }
});

async function collectDevtoList(): Promise<CollectedList> {
  const listKind = dashboardListFromUrl(location.href);
  if (!listKind) {
    throw new Error(
      "Open dev.to/dashboard/following_users or user_followers first.",
    );
  }

  const people = new Map<string, SourcePerson>();
  if (listKind === "following_users") {
    for (const person of await fetchFollowingPages()) {
      people.set(person.handle.toLowerCase(), person);
    }
  }

  // Chrome ends the service worker if one message takes five minutes to answer.
  const deadline = Date.now() + 200_000;
  let stableRounds = 0;
  while (stableRounds < 3 && Date.now() < deadline) {
    const before = people.size;
    for (const person of readDashboardPeople(listKind)) {
      people.set(person.handle.toLowerCase(), person);
    }
    stableRounds = people.size === before ? stableRounds + 1 : 0;
    window.scrollTo(0, document.body.scrollHeight);
    await wait(500);
  }

  return {
    people: [...people.values()],
    pageUrl: location.href,
    complete: stableRounds >= 3,
  };
}

async function fetchFollowingPages(): Promise<SourcePerson[]> {
  const people: SourcePerson[] = [];
  for (let page = 0; page < 30; page += 1) {
    const signature = Math.floor(Date.now() / 4e5);
    const response = await fetch(
      `/followings/users?page=${page}&controller_action=following_users&signature=${signature}`,
      { credentials: "include", headers: { Accept: "application/json" } },
    );
    if (!response.ok) {
      break;
    }
    const rows = (await response.json()) as Array<{
      username?: string;
      name?: string;
      path?: string;
    }>;
    if (!Array.isArray(rows) || rows.length === 0) {
      break;
    }
    for (const row of rows) {
      if (!row.username) {
        continue;
      }
      people.push({
        id: row.username.toLowerCase(),
        handle: row.username,
        name: row.name ?? null,
        bio: null,
        urls: [`https://dev.to/${row.username}`],
        profileUrl: `https://dev.to/${row.username}`,
        list: "following",
      });
    }
  }
  return people;
}

function readDashboardPeople(
  listKind: "following_users" | "user_followers",
): SourcePerson[] {
  const nodes = [
    ...document.querySelectorAll<HTMLElement>(
      ".single-article .dashboard-username, .single-article a.block-link",
    ),
  ];
  const people: SourcePerson[] = [];
  for (const node of nodes) {
    const text = node.textContent?.trim() ?? "";
    const href =
      node instanceof HTMLAnchorElement
        ? node.getAttribute("href")
        : node.closest("a")?.getAttribute("href");
    const handle = text.startsWith("@")
      ? text.slice(1)
      : href?.split("/").filter(Boolean)[0];
    if (!handle || !/^[A-Za-z0-9_]+$/.test(handle)) {
      continue;
    }
    if (["dashboard", "enter", "search", "settings"].includes(handle)) {
      continue;
    }
    people.push({
      id: handle.toLowerCase(),
      handle,
      name: null,
      bio: null,
      urls: [`https://dev.to/${handle}`],
      profileUrl: `https://dev.to/${handle}`,
      list: listKind === "following_users" ? "following" : "followers",
    });
  }
  return people;
}

function wait(ms: number): Promise<void> {
  return new Promise((resolve) => {
    window.setTimeout(resolve, ms);
  });
}

publish();
