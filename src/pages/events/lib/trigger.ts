import type { Trigger, TriggerDraft, TriggerInput } from "@/lib/api";
import { toLines } from "../../../lib/lines.ts";

/** triggerInput is the put that keeps a listed trigger as it is. A schedule
 * sends only its interval: the server fixes its source, type and filter.
 * draftRevision, when the editor loaded an unsaved draft, publishes over that
 * draft only while it is unchanged; the server refuses a stale one. */
export function triggerInput(trigger: Trigger, draftRevision?: number): TriggerInput {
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
    ...(draftRevision ? { draft_revision: draftRevision } : {}),
  };
}

/** The edit dialog's fields as an unpublished draft last left them. */
export interface TriggerDraftFields {
  name: string;
  source_id: string;
  declared_event_type: string;
  workflow: string;
  filter: string;
  when: string;
  inputs: string;
  within: string;
}

export function draftFields(draft: TriggerDraft): TriggerDraftFields {
  const body = draft.body;
  return {
    name: draft.name,
    source_id: body.source_id ?? "",
    declared_event_type: body.declared_event_type ?? "",
    workflow: body.workflow_id,
    filter: toLines(body.filter ?? {}),
    when: body.when ?? "",
    inputs: toLines(body.inputs ?? {}),
    within: body.within_seconds ? `${body.within_seconds}s` : "",
  };
}
