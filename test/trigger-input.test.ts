import { deepStrictEqual } from "node:assert";
import { test } from "node:test";

import { triggerInput } from "../src/pages/events/lib/trigger.ts";
import type { Trigger } from "../src/lib/api.ts";

test("editing a trigger retains its expression and policy settings", () => {
  const trigger: Trigger = {
    id: "trigger", name: "triage", source_id: "source", declared_event_type: "issue.opened",
    workflow_id: "workflow", workflow: "Triage", enabled: true, status: "armed", unsigned: false,
    when: "event.fields.number > 0", inputs: { repository: "{'owner': event.fields.owner}" },
    event_type_id: "type", mapping_id: "mapping", within: "5m", owner: "operator", purpose: "Triage issues",
    review_at: "2026-12-08T00:00:00Z", end_condition: { done: true }, version: 2,
  };
  deepStrictEqual(triggerInput(trigger), {
    name: "triage", source_id: "source", declared_event_type: "issue.opened", workflow_id: "workflow",
    disabled: false, filter: undefined, when: trigger.when, inputs: trigger.inputs,
    event_type_id: "type", mapping_id: "mapping", within: "5m", owner: "operator", purpose: "Triage issues",
    review_at: trigger.review_at, end_condition: trigger.end_condition, expected_version: 2,
  });
});
