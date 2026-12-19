import { isRuntimeMessage } from "../shared/messages";
import type { PageReport, RuntimeMessage } from "../shared/types";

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
  if (!isRuntimeMessage(message) || message.type !== "GET_PAGE_REPORT") {
    return;
  }
  const reply: RuntimeMessage = {
    type: "PAGE_REPORT",
    report: collectReport(),
  };
  sendResponse(reply);
});

publish();

let timer: number | undefined;
const observer = new MutationObserver(() => {
  window.clearTimeout(timer);
  timer = window.setTimeout(publish, 400);
});
observer.observe(document.documentElement, { childList: true, subtree: true });
