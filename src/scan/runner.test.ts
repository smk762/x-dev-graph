import { beforeEach, describe, expect, it, vi } from "vitest";
import { STORAGE_KEY } from "../shared/constants";
import { DEFAULT_STATE } from "../shared/storage";
import type { ActiveScan, StoredState } from "../shared/types";

const matchXPerson = vi.hoisted(() => vi.fn());
const collectXPeople = vi.hoisted(() => vi.fn());
vi.mock("./match-x", () => ({ matchXPerson }));
vi.mock("./tabs", () => ({ collectXPeople, collectDevtoPeople: vi.fn() }));

const people = ["a", "b", "c"].map((handle) => ({
  id: handle,
  handle,
  name: null,
  bio: null,
  urls: [],
  profileUrl: `https://x.com/${handle}`,
}));

function scan(fields: Partial<ActiveScan>): ActiveScan {
  return {
    id: "scan",
    kind: "x-to-dev",
    status: "running",
    startedAt: "",
    updatedAt: "",
    sourcePeople: people,
    cursor: 0,
    matches: [],
    collisions: [],
    progress: { phase: "matching", current: 0, total: 3, message: "" },
    error: null,
    xFollowingHandles: [],
    ...fields,
  };
}

let store: Record<string, unknown>;
const state = () => store[STORAGE_KEY] as StoredState;

/** A fresh module is a fresh service worker: in-memory flags are gone, storage is not. */
async function newWorker(activeScan: ActiveScan | null) {
  store = { [STORAGE_KEY]: { ...structuredClone(DEFAULT_STATE), activeScan } };
  vi.stubGlobal("chrome", {
    runtime: { getPlatformInfo: async () => ({}) },
    storage: {
      local: {
        get: async (key: string) => ({ [key]: structuredClone(store[key]) }),
        set: async (items: object) => {
          Object.assign(store, structuredClone(items));
        },
      },
    },
  });
  vi.resetModules();
  return import("./runner");
}

beforeEach(() => {
  matchXPerson.mockReset().mockResolvedValue({ match: null, collision: null });
  collectXPeople.mockReset().mockResolvedValue({ people, pageUrl: "", complete: true });
});

describe("scan recovery", () => {
  it("continues a scan whose worker was stopped", async () => {
    const worker = await newWorker(scan({ cursor: 1 }));
    await worker.recoverScan();
    expect(matchXPerson.mock.calls.map(([person]) => person.handle)).toEqual(["b", "c"]);
    expect(state().activeScan?.status).toBe("completed");
    expect(state().snapshots).toHaveLength(1);
  });

  it.each(["completed", "cancelled", "error"] as const)(
    "leaves a %s scan alone",
    async (status) => {
      const worker = await newWorker(scan({ status }));
      await worker.recoverScan();
      expect(matchXPerson).not.toHaveBeenCalled();
      expect(state().snapshots).toHaveLength(0);
    },
  );

  it("makes an interrupted collection resumable", async () => {
    const worker = await newWorker(scan({ status: "collecting", sourcePeople: [] }));
    await worker.recoverScan();
    expect(state().activeScan?.status).toBe("error");
    await worker.resumeScan();
    expect(state().activeScan).toMatchObject({ status: "completed", error: null });
  });

  it("does not drop a scan started while the worker wakes", async () => {
    const worker = await newWorker(null);
    await Promise.all([worker.recoverScan(), worker.startScan("x-to-dev")]);
    expect(state().activeScan?.status).toBe("completed");
  });

  it("cancels a scan left over from a stopped worker", async () => {
    const worker = await newWorker(scan({}));
    await Promise.all([worker.recoverScan(), worker.requestCancel()]);
    expect(state().activeScan?.status).toBe("cancelled");
    expect(matchXPerson).not.toHaveBeenCalled();
  });
});

describe("scan run", () => {
  it("cancels part way and resumes from the same person", async () => {
    const worker = await newWorker(null);
    matchXPerson.mockImplementationOnce(async () => {
      void worker.requestCancel();
      return { match: null, collision: null };
    });
    await worker.startScan("x-to-dev");
    expect(state().activeScan).toMatchObject({ status: "cancelled", cursor: 1 });
    await worker.resumeScan();
    expect(matchXPerson).toHaveBeenCalledTimes(3);
    expect(state().activeScan?.status).toBe("completed");
  });

  it("reports an empty source list instead of finishing with nothing", async () => {
    const worker = await newWorker(null);
    collectXPeople.mockResolvedValue({ people: [], pageUrl: "", complete: false });
    await worker.startScan("x-to-dev");
    expect(state().activeScan).toMatchObject({
      status: "error",
      error: "No accounts found in your X list.",
    });
  });
});
