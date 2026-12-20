const HEARTBEAT_MS = 20_000;

let holders = 0;
let timer: ReturnType<typeof setInterval> | undefined;

/**
 * Chrome stops an idle service worker after 30 seconds, and waiting on a fetch counts
 * as idle. Any extension API call resets that timer.
 */
export async function withKeepAlive<T>(task: () => Promise<T>): Promise<T> {
  holders += 1;
  timer ??= setInterval(() => {
    void chrome.runtime.getPlatformInfo();
  }, HEARTBEAT_MS);
  try {
    return await task();
  } finally {
    holders -= 1;
    if (holders === 0) {
      clearInterval(timer);
      timer = undefined;
    }
  }
}
