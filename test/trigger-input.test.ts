import { deepStrictEqual } from "node:assert";
import { test } from "node:test";

import { draftFields, triggerInput } from "../src/pages/events/lib/trigger.ts";
import type { Trigger, TriggerDraft } from "../src/lib/api.ts";

const trigger: Trigger = {
  id: "trigger", name: "triage", source_id: "source", declared_event_type: "issue.opened",
  workflow_id: "workflow", workflow: "Triage", enabled: true, status: "armed", unsigned: false,
  when: "event.fields.number > 0", inputs: { repository: "{'owner': event.fields.owner}" },
  event_type_id: "type", mapping_id: "mapping", within: "5m", owner: "operator", purpose: "Triage issues",
  review_at: "2026-12-08T00:00:00Z", end_condition: { done: true }, version: 2,
};

test("editing a trigger retains its expression and policy settings", () => {
  deepStrictEqual(triggerInput(trigger), {
    name: "triage", source_id: "source", declared_event_type: "issue.opened", workflow_id: "workflow",
    disabled: false, filter: undefined, when: trigger.when, inputs: trigger.inputs,
    event_type_id: "type", mapping_id: "mapping", within: "5m", owner: "operator", purpose: "Triage issues",
    review_at: trigger.review_at, end_condition: trigger.end_condition, expected_version: 2,
  });
});

test("publishing over a draft names the revision it was read at, and otherwise names none", () => {
  deepStrictEqual(triggerInput(trigger, 7).draft_revision, 7);
  deepStrictEqual(triggerInput(trigger, 7).expected_version, 2);
  deepStrictEqual("draft_revision" in triggerInput(trigger), false);
});

test("an unsaved draft supplies the edit form's values", () => {
  const draft: TriggerDraft = {
    artefact_id: trigger.id, name: "triage-draft", base_version: 2, revision: 7,
    updated_by: "operator", updated_at: "2026-12-08T00:00:00Z",
    body: {
      source_id: "other-source", declared_event_type: "issue.closed", workflow_id: "other-workflow",
      filter: { action: "closed" }, when: "event.fields.number > 1",
      inputs: { repository: "event.fields.repo" }, within_seconds: 900,
    },
  };
  deepStrictEqual(draftFields(draft), {
    name: "triage-draft", source_id: "other-source", declared_event_type: "issue.closed",
    workflow: "other-workflow", filter: "action=closed", when: "event.fields.number > 1",
    inputs: "repository=event.fields.repo", within: "900s",
  });
});
