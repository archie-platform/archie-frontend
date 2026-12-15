import assert from "node:assert/strict";
import test from "node:test";

import { pendingProposals, pendingSteps } from "../src/onboarding/steps.ts";

const model = (name?: string) => ({ model: name ?? "" });
const extension = (state: string, enabled: boolean) => ({ state, enabled });

test("an empty dashboard lists every step, and a configured one lists none", () => {
  assert.deepEqual(pendingSteps({}, [], null), ["model", "extension"]);
  assert.deepEqual(
    pendingSteps({ default: model("llama") }, [extension("running", true)], { drafted: true, proposals: [] }),
    [],
  );
});

test("a stopped extension does not count as installed", () => {
  assert.deepEqual(pendingSteps({ default: model("llama") }, [extension("stopped", false)], { drafted: false, proposals: [] }), [
    "extension",
  ]);
});

test("drafted starter proposals still waiting are a step, and answered ones are not", () => {
  const pending = { state: "pending" } as never;
  const approved = { state: "approved" } as never;
  assert.equal(pendingProposals({ drafted: true, proposals: [pending, pending, approved] }), 2);
  assert.deepEqual(pendingSteps({ default: model("x") }, [extension("running", true)], { drafted: true, proposals: [pending] }), [
    "proposals",
  ]);
  assert.deepEqual(
    pendingSteps({ default: model("x") }, [extension("running", true)], { drafted: true, proposals: [approved] }),
    [],
  );
  assert.equal(pendingProposals(null), 0);
});
