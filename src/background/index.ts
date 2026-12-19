import { isRuntimeMessage } from "../shared/messages";
import type {
  PageReport,
  RuntimeMessage,
  SessionStatus,
  TabPresence,
} from "../shared/types";
import { dashboardListFromUrl, isDevtoUrl, isXUrl } from "../shared/urls";
import { requestCancel, resumeScan, startScan } from "../scan/runner";

const reportsByTab = new Map<number, PageReport>();

chrome.runtime.onInstalled.addListener(() => {
  void chrome.sidePanel.setPanelBehavior({ openPanelOnActionClick: false });
  void resumeScan();
});

chrome.runtime.onStartup.addListener(() => {
  void resumeScan();
});

chrome.tabs.onRemoved.addListener((tabId) => {
  reportsByTab.delete(tabId);
});

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  if (!isRuntimeMessage(message)) {
    return;
  }

  if (message.type === "PAGE_REPORT" && sender.tab?.id !== undefined) {
    reportsByTab.set(sender.tab.id, message.report);
    sendResponse({ ok: true });
    return;
  }

  if (message.type === "GET_SESSION_STATUS") {
    void collectSessionStatus().then((status) => {
      const reply: RuntimeMessage = { type: "SESSION_STATUS", status };
      sendResponse(reply);
    });
    return true;
  }

  if (message.type === "START_SCAN") {
    void startScan(message.kind).then(() => sendResponse({ ok: true }));
    return true;
  }

  if (message.type === "CANCEL_SCAN") {
    requestCancel();
    sendResponse({ ok: true });
    return;
  }

  if (message.type === "RESUME_SCAN") {
    void resumeScan().then(() => sendResponse({ ok: true }));
    return true;
  }
});

async function collectSessionStatus(): Promise<SessionStatus> {
  const tabs = await chrome.tabs.query({
    url: ["https://x.com/*", "https://twitter.com/*", "https://dev.to/*"],
  });
  const xTab = pickBestTab(tabs, isXUrl);
  const devtoTab = pickBestTab(tabs, isDevtoUrl, (tab) =>
    dashboardListFromUrl(tab.url) !== null,
  );

  return {
    x: await presenceForTab(xTab, "x"),
    devto: await presenceForTab(devtoTab, "devto"),
  };
}

function pickBestTab(
  tabs: chrome.tabs.Tab[],
  match: (url: string | undefined) => boolean,
  prefer?: (tab: chrome.tabs.Tab) => boolean,
): chrome.tabs.Tab | undefined {
  const matched = tabs.filter((tab) => match(tab.url));
  if (prefer) {
    const preferred = matched.find(prefer);
    if (preferred) {
      return preferred;
    }
  }
  return matched.find((tab) => tab.active) ?? matched[0];
}

async function presenceForTab(
  tab: chrome.tabs.Tab | undefined,
  surface: PageReport["surface"],
): Promise<TabPresence> {
  if (!tab?.id || !tab.url) {
    return emptyPresence();
  }

  const live = await requestPageReport(tab.id);
  const cached = reportsByTab.get(tab.id);
  const report = live ?? cached ?? null;

  return {
    open: true,
    signedIn: report?.signedIn ?? false,
    handle: report?.handle ?? null,
    url: tab.url,
    dashboardList:
      report?.dashboardList ??
      (surface === "devto" ? dashboardListFromUrl(tab.url) : null),
  };
}

async function requestPageReport(tabId: number): Promise<PageReport | null> {
  try {
    const response = (await chrome.tabs.sendMessage(tabId, {
      type: "GET_PAGE_REPORT",
    } satisfies RuntimeMessage)) as RuntimeMessage | undefined;
    if (response?.type === "PAGE_REPORT") {
      reportsByTab.set(tabId, response.report);
      return response.report;
    }
  } catch {
    // Content script may not be injected yet on a freshly opened tab.
  }
  return reportsByTab.get(tabId) ?? null;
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
