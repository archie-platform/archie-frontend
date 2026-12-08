import type { Trigger, TriggerInput } from "@/lib/api";

/** triggerInput is the put that keeps a listed trigger as it is. A schedule
 * sends only its interval: the server fixes its source, type and filter. */
export function triggerInput(trigger: Trigger): TriggerInput {
  if (trigger.every) return { name: trigger.name, every: trigger.every, workflow_id: trigger.workflow_id, disabled: !trigger.enabled };
  return {
    name: trigger.name,
    source_id: trigger.source_id,
    declared_event_type: trigger.declared_event_type,
    filter: trigger.filter,
    workflow_id: trigger.workflow_id,
    disabled: !trigger.enabled,
    when: trigger.when,
    inputs: trigger.inputs,
    event_type_id: trigger.event_type_id,
    mapping_id: trigger.mapping_id,
    within: trigger.within,
    owner: trigger.owner,
    purpose: trigger.purpose,
    review_at: trigger.review_at,
    end_condition: trigger.end_condition,
    expected_version: trigger.version,
  };
}
