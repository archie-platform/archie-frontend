import assert from "node:assert/strict";
import test from "node:test";

import { api, ApiError, describeError } from "../src/lib/api.ts";
import { errors } from "../src/copy/errors/index.ts";
import { unreachable } from "../src/lib/reachability.ts";

// Guards the one place a caught error becomes text: a dropped connection must
// read as the catalogue's network copy (not "TypeError: Failed to fetch"), an
// expired session as sign-in copy, and a thrown non-Error never as
// "[object Object]".
test("describeError turns a failure into operator copy", async () => {
  const fallback = "Could not load runs";
  const realFetch = globalThis.fetch;
  globalThis.fetch = () => Promise.reject(new TypeError("Failed to fetch"));
  let dropped: unknown;
  try {
    await api.runs();
  } catch (err) {
    dropped = err;
  } finally {
    globalThis.fetch = realFetch;
  }

  const cases: { name: string; err: unknown; want: string }[] = [
    { name: "dropped connection", err: dropped, want: errors.common.network },
    { name: "expired session", err: new ApiError("unauthorized", 401), want: errors.common.sessionExpired },
    { name: "server reason", err: new ApiError("task is not awaiting approval", 409), want: "task is not awaiting approval" },
    { name: "known code maps to catalogue", err: new ApiError("raw server text", 409, undefined, "https://archie.platform/errors/conflict"), want: errors.codes["https://archie.platform/errors/conflict"] },
    { name: "unknown code falls back to server reason", err: new ApiError("task is not awaiting approval", 409, undefined, "https://archie.platform/errors/unknown-code"), want: "task is not awaiting approval" },
    { name: "plain object", err: { code: 1 }, want: fallback },
    { name: "empty message", err: new Error(""), want: fallback },
  ];
  for (const c of cases) assert.equal(describeError(c.err, fallback), c.want, c.name);
});

// A restart of the binary is answered by whatever sits in front of it: a bare
// status with no reason attached, which the operator must read as a sentence
// rather than as the code. A reason from the server is still passed through
// unchanged, and an unexplained status from the server itself is still text.
test("a status with no reason reads as a restart, not as a code", async () => {
  const realFetch = globalThis.fetch;
  const cases: { name: string; status: number; type?: string; body?: string; want: string; reached: boolean }[] = [
    { name: "proxy 404", status: 404, type: "text/html", body: "<html>404</html>", want: errors.common.restarting, reached: false },
    { name: "proxy 503", status: 503, want: errors.common.restarting, reached: false },
    { name: "proxy 504", status: 504, want: errors.common.restarting, reached: false },
    { name: "server reason", status: 409, type: "text/plain", body: "task is not awaiting approval\n", want: "task is not awaiting approval", reached: true },
    { name: "problem detail", status: 422, type: "application/problem+json", body: JSON.stringify({ detail: "alias is not a model" }), want: "alias is not a model", reached: true },
    { name: "problem with known code maps to catalogue", status: 409, type: "application/problem+json", body: JSON.stringify({ detail: "raw server text", type: "https://archie.platform/errors/conflict" }), want: errors.codes["https://archie.platform/errors/conflict"], reached: true },
    { name: "problem with unknown code falls back to detail", status: 409, type: "application/problem+json", body: JSON.stringify({ detail: "task is not awaiting approval", type: "https://archie.platform/errors/unknown" }), want: "task is not awaiting approval", reached: true },
    { name: "problem with about:blank type uses detail", status: 422, type: "application/problem+json", body: JSON.stringify({ detail: "alias is not a model", type: "about:blank" }), want: "alias is not a model", reached: true },
    { name: "unexplained refusal", status: 500, want: errors.common.noReason(500), reached: true },
  ];
  try {
    for (const c of cases) {
      unreachable.value = false;
      globalThis.fetch = async () =>
        new Response(c.body ?? "", { status: c.status, headers: c.type ? { "Content-Type": c.type } : {} });
      let message = "";
      try {
        await api.runs();
      } catch (err) {
        message = describeError(err, "fallback");
      }
      assert.equal(message, c.want, c.name);
      assert.equal(unreachable.value, !c.reached, `${c.name}: reachability`);
    }
  } finally {
    globalThis.fetch = realFetch;
    unreachable.value = false;
  }
});
