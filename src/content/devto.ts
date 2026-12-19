import { isRuntimeMessage } from "../shared/messages";
import type { PageReport, RuntimeMessage } from "../shared/types";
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
