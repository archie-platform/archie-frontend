import type { Schedule, ScheduleDraft, ScheduleInput } from "@/lib/api";
import { toLines } from "../../../lib/lines.ts";

/** scheduleInput is the put that keeps a listed schedule's ownership and
 * policy settings while the editor changes its timing. draftRevision, when the
 * editor loaded an unsaved draft, publishes over that draft only while it is
 * unchanged; the server refuses a stale one. */
export function scheduleInput(schedule?: Schedule, draftRevision?: number): ScheduleInput {
  return {
    name: schedule?.name ?? "",
    owner: schedule?.owner ?? "",
    purpose: schedule?.purpose ?? "",
    kind: (schedule?.kind || undefined) as ScheduleInput["kind"],
    cron: schedule?.cron ?? "",
    every: schedule?.every ?? "",
    at: schedule?.at ?? null,
    time_zone: schedule?.time_zone ?? "",
    workflow_id: schedule?.workflow_id ?? "",
    inputs: schedule?.inputs,
    end_condition: schedule?.end_condition,
    review_at: schedule?.review_at ?? null,
    disabled: schedule ? !schedule.enabled : false,
    expected_version: schedule?.version,
    ...(draftRevision ? { draft_revision: draftRevision } : {}),
  };
}

/** The edit dialog's fields as a schedule's unpublished draft last left them. */
export interface ScheduleDraftFields {
  name: string;
  kind: string;
  cron: string;
  every: string;
  at: string;
  time_zone: string;
  workflow: string;
  inputs: string;
}

export function scheduleDraftFields(draft: ScheduleDraft): ScheduleDraftFields {
  const body = draft.body;
  return {
    name: draft.name,
    kind: body.kind || "cron",
    cron: body.cron ?? "",
    every: body.every_seconds ? `${body.every_seconds}s` : "",
    at: body.at_time ?? "",
    time_zone: body.time_zone ?? "UTC",
    workflow: body.workflow_id,
    inputs: toLines(body.inputs ?? {}),
  };
}
