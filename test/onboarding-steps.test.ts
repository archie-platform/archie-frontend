import assert from "node:assert/strict";
import test from "node:test";

import { pendingProposals, pendingSteps } from "../src/onboarding/steps.ts";

const extension = (state: string, enabled: boolean) => ({ state, enabled });

test("an empty dashboard lists the local steps, and a configured one lists none", () => {
  assert.deepEqual(pendingSteps([], null), ["extension"]);
  assert.deepEqual(pendingSteps([extension("running", true)], { drafted: true, proposals: [] }), []);
});

test("a stopped extension does not count as installed", () => {
  assert.deepEqual(pendingSteps([extension("stopped", false)], { drafted: false, proposals: [] }), ["extension"]);
});

test("drafted starter proposals still waiting are a step, and answered ones are not", () => {
  const pending = { state: "pending" } as never;
  const approved = { state: "approved" } as never;
  assert.equal(pendingProposals({ drafted: true, proposals: [pending, pending, approved] }), 2);
  assert.deepEqual(pendingSteps([extension("running", true)], { drafted: true, proposals: [pending] }), ["proposals"]);
  assert.deepEqual(pendingSteps([extension("running", true)], { drafted: true, proposals: [approved] }), []);
  assert.equal(pendingProposals(null), 0);
});
