import assert from "node:assert/strict";
import test from "node:test";

import { serializePromptValue } from "../src/chat/prompt-tokens.ts";

test("serializePromptValue maps text and tokens into the chat wire format", () => {
  const cases = [
    [["Review the retry policy"], "Review the retry policy"],
    [
      ["Check ", { id: "1", type: "workflow", value: "wf-1", label: "Event triage" }, " runs"],
      "Check @Event triage runs",
    ],
  ] as const;

  for (const [value, expected] of cases) {
    assert.equal(serializePromptValue([...value]), expected);
  }
});
