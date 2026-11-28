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
  };
}
