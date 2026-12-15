import assert from "node:assert/strict";
import test from "node:test";

import { conditionFor } from "../src/lib/filter-term.ts";

test("a structured filter writes the same sys_query term the server parses", () => {
  assert.equal(conditionFor("state", "is", "running"), "state=running");
  assert.equal(conditionFor("state", "is not", "running"), "state!=running");
  assert.equal(conditionFor("name", "contains", "deploy"), "nameLIKEdeploy");
  assert.equal(conditionFor(" state ", "is", " running "), "state=running");
  assert.equal(conditionFor("", "is", "running"), "");
  assert.equal(conditionFor("state", "is", "  "), "");
});
