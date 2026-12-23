import assert from "node:assert/strict";
import test from "node:test";

import {
  createReconnectController,
  formatFailureKind,
  reconnectBackoffMs,
  resolveOrgCrumb,
} from "../src/lib/reachability.ts";

test("resolveOrgCrumb omits empty org segments and prefers name over slug", () => {
  const cases = [
    { name: "empty when nothing loaded", orgs: [], homeOrg: "", activeOrg: null, want: "" },
    { name: "empty when org has blank name and slug", orgs: [{ id: "1", name: "  ", slug: "" }], homeOrg: "1", activeOrg: null, want: "" },
    { name: "falls back to slug when name is missing", orgs: [{ id: "1", slug: "acme-ops" }], homeOrg: "1", activeOrg: null, want: "acme-ops" },
    { name: "uses matching homeOrg name", orgs: [{ id: "1", name: "Acme Ops", slug: "acme" }, { id: "2", name: "Other" }], homeOrg: "1", activeOrg: null, want: "Acme Ops" },
    { name: "falls back to activeOrg when homeOrg is absent", orgs: [], homeOrg: "", activeOrg: { id: "2", name: "Active Org" }, want: "Active Org" },
  ];
  for (const c of cases) {
    assert.equal(resolveOrgCrumb(c.orgs, c.homeOrg, c.activeOrg), c.want, c.name);
  }
});

test("reconnectBackoffMs caps at 15 seconds", () => {
  assert.deepEqual(
    [0, 1, 2, 3, 4, 10].map((attempt) => reconnectBackoffMs(attempt)),
    [2000, 4000, 8000, 15000, 15000, 15000],
  );
});

test("formatFailureKind distinguishes network and HTTP errors", () => {
  assert.equal(formatFailureKind(null), "Unknown error");
  assert.equal(
    formatFailureKind({ kind: "network", status: 0, endpoint: "/api/orgs", message: "down", at: 1 }),
    "Network error",
  );
  assert.equal(
    formatFailureKind({ kind: "http", status: 502, endpoint: "/api/system/health", message: "bad gateway", at: 1 }),
    "HTTP 502",
  );
  assert.equal(
    formatFailureKind({ kind: "http", status: 503, endpoint: "/api/auth/status", message: "unavailable", at: 1 }),
    "HTTP 503",
  );
});

test("createReconnectController backs off, prevents duplicate polls, recovers, and cleans up timers", async () => {
  let now = 0;
  let nextTimerId = 1;
  const timeouts = new Map<number, { fn: () => void; delay: number }>();
  const intervals = new Map<number, { fn: () => void; delay: number }>();
  const clearedTimeouts: number[] = [];
  const clearedIntervals: number[] = [];

  let probeCalls = 0;
  let recoveredCalls = 0;
  let resolveProbe: ((ok: boolean) => void) | null = null;

  const controller = createReconnectController({
    probe: () => {
      probeCalls += 1;
      return new Promise<boolean>((resolve) => {
        resolveProbe = resolve;
      });
    },
    onRecovered: () => {
      recoveredCalls += 1;
    },
    nowFn: () => now,
    setTimeoutFn: ((fn: () => void, delay?: number) => {
      const id = nextTimerId++;
      timeouts.set(id, { fn, delay: delay ?? 0 });
      return id as unknown as ReturnType<typeof setTimeout>;
    }) as typeof setTimeout,
    clearTimeoutFn: ((id: ReturnType<typeof setTimeout>) => {
      const key = id as unknown as number;
      clearedTimeouts.push(key);
      timeouts.delete(key);
    }) as typeof clearTimeout,
    setIntervalFn: ((fn: () => void, delay?: number) => {
      const id = nextTimerId++;
      intervals.set(id, { fn, delay: delay ?? 0 });
      return id as unknown as ReturnType<typeof setInterval>;
    }) as typeof setInterval,
    clearIntervalFn: ((id: ReturnType<typeof setInterval>) => {
      const key = id as unknown as number;
      clearedIntervals.push(key);
      intervals.delete(key);
    }) as typeof clearInterval,
  });

  controller.start();
  assert.equal(controller.active.value, true);
  assert.equal(controller.retryInSeconds.value, 2);
  assert.equal([...timeouts.values()][0]?.delay, 2000);

  // Calling start again while active does not schedule duplicate timers.
  controller.start();
  assert.equal(timeouts.size, 1);

  // Tick countdown by 1s.
  now += 1000;
  [...intervals.values()][0]?.fn();
  assert.equal(controller.retryInSeconds.value, 1);

  // Manual retry triggers one probe; concurrent retryNow calls are ignored.
  const firstRetry = controller.retryNow();
  const duplicateRetry = controller.retryNow();
  assert.equal(probeCalls, 1);
  assert.equal(controller.retrying.value, true);
  assert.equal(await duplicateRetry, false);

  // First failure backs off to 4s.
  resolveProbe?.(false);
  assert.equal(await firstRetry, false);
  assert.equal(controller.attempt.value, 1);
  assert.equal(controller.retryInSeconds.value, 4);
  assert.equal([...timeouts.values()][0]?.delay, 4000);

  // Second retry succeeds, runs recovery once, and clears all timers.
  const secondRetry = controller.retryNow();
  assert.equal(probeCalls, 2);
  resolveProbe?.(true);
  assert.equal(await secondRetry, true);
  assert.equal(recoveredCalls, 1);
  assert.equal(controller.active.value, false);
  assert.equal(timeouts.size, 0);
  assert.equal(intervals.size, 0);

  // Calling stop after restart clears scheduled timers immediately.
  controller.start();
  assert.equal(timeouts.size, 1);
  assert.equal(intervals.size, 1);
  controller.stop();
  assert.equal(timeouts.size, 0);
  assert.equal(intervals.size, 0);
  assert.ok(clearedTimeouts.length > 0);
  assert.ok(clearedIntervals.length > 0);
});
