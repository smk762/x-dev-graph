import type {
  CollectedList,
  PageReport,
  RuntimeMessage,
  SourcePerson,
  XSourceList,
} from "../shared/types";
import { dashboardListFromUrl, isXUrl } from "../shared/urls";
import { sleep } from "./http";
import { pathParts } from "./links";

export async function collectXPeople(source: XSourceList): Promise<CollectedList> {
  const { tab, handle } = await findSignedInXTab();
  const [owner, page] = pathParts(tab.url ?? "");
  const onList =
    owner?.toLowerCase() === handle.toLowerCase() && page === "following";
  // X only loads more rows while the tab is visible, so bring it to the front.
  await showTab(tab.id, onList ? null : `https://x.com/${handle}/following`);
  return collectList(tab.id, { type: "COLLECT_X_LIST", source, owner: handle });
}

export async function collectDevtoPeople(
  list: "following_users" | "user_followers",
): Promise<CollectedList> {
  const tabs = await chrome.tabs.query({ url: "https://dev.to/*" });
  const exact = tabs.find((tab) => dashboardListFromUrl(tab.url) === list);
  const tab = exact ?? tabs.find((item) => item.active) ?? tabs[0];
  if (tab?.id === undefined) {
    throw new Error("Open a signed-in dev.to tab first.");
  }
  await showTab(tab.id, exact ? null : `https://dev.to/dashboard/${list}`);
  const landed = await chrome.tabs.get(tab.id);
  if (dashboardListFromUrl(landed.url) !== list) {
    throw new Error("dev.to did not open your dashboard. Sign in there and try again.");
  }
  return collectList(tab.id, { type: "COLLECT_DEVTO_LIST" });
}

/** Reads one public X profile in a background tab, then closes that tab. */
export async function collectXProfile(handle: string): Promise<SourcePerson> {
  const tab = await chrome.tabs.create({
    url: `https://x.com/${handle}`,
    active: false,
  });
  if (tab.id === undefined) {
    throw new Error("Could not open the X profile.");
  }
  try {
    await waitForTab(tab.id);
    const response = await send(tab.id, { type: "COLLECT_X_PROFILE", handle });
    if (response?.type === "COLLECTED_PROFILE") {
      return response.person;
    }
    throw new Error(
      response?.type === "COLLECT_ERROR"
        ? response.error
        : "The X profile could not be read.",
    );
  } finally {
    await chrome.tabs.remove(tab.id).catch(() => undefined);
  }
}

async function findSignedInXTab(): Promise<{
  tab: chrome.tabs.Tab & { id: number };
  handle: string;
}> {
  const tabs = await chrome.tabs.query({
    url: ["https://x.com/*", "https://twitter.com/*"],
  });
  if (tabs.length === 0) {
    throw new Error("Open a signed-in X tab first.");
  }
  tabs.sort((a, b) => Number(b.active) - Number(a.active));
  for (const tab of tabs) {
    if (tab.id === undefined) {
      continue;
    }
    const report = await pageReport(tab.id);
    if (report?.handle) {
      return { tab: { ...tab, id: tab.id }, handle: report.handle };
    }
  }
  throw new Error("Could not read the signed-in X handle. Open x.com, sign in and try again.");
}

async function pageReport(tabId: number): Promise<PageReport | null> {
  try {
    const response = await send(tabId, { type: "GET_PAGE_REPORT" });
    return response?.type === "PAGE_REPORT" ? response.report : null;
  } catch {
    return null;
  }
}

async function collectList(
  tabId: number,
  message: RuntimeMessage,
): Promise<CollectedList> {
  const response = await send(tabId, message);
  if (response?.type === "COLLECTED_LIST") {
    return response.list;
  }
  if (response?.type === "COLLECT_ERROR") {
    throw new Error(response.error);
  }
  throw new Error("The source tab did not return a list.");
}

async function send(
  tabId: number,
  message: RuntimeMessage,
): Promise<RuntimeMessage | undefined> {
  await ensureContentScript(tabId);
  return (await chrome.tabs.sendMessage(tabId, message)) as RuntimeMessage | undefined;
}

async function ensureContentScript(tabId: number): Promise<void> {
  try {
    await chrome.tabs.sendMessage(tabId, {
      type: "GET_PAGE_REPORT",
    } satisfies RuntimeMessage);
  } catch {
    const tab = await chrome.tabs.get(tabId);
    const host = isXUrl(tab.url) ? "x.com" : "dev.to";
    const entry = chrome.runtime
      .getManifest()
      .content_scripts?.find((script) =>
        script.matches?.some((pattern) => pattern.includes(host)),
      );
    if (!entry?.js?.length) {
      throw new Error("Reload the source tab and try the scan again.");
    }
    await chrome.scripting.executeScript({ target: { tabId }, files: entry.js });
    await sleep(400);
  }
}

async function showTab(tabId: number, url: string | null): Promise<void> {
  await chrome.tabs.update(tabId, url ? { active: true, url } : { active: true });
  if (url) {
    // The tab can still report the old page as complete for a moment.
    await sleep(300);
  }
  await waitForTab(tabId);
}

async function waitForTab(tabId: number): Promise<void> {
  for (let i = 0; i < 60; i += 1) {
    const tab = await chrome.tabs.get(tabId);
    if (tab.status === "complete" && tab.url && tab.url !== "about:blank") {
      await sleep(800);
      return;
    }
    await sleep(250);
  }
}
