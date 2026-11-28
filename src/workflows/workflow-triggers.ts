import type { Trigger } from "@/lib/api";
import { startedBy } from "./use-workflow-list";

/** One way a workflow gets started, as the canvas's start card lists it. */
export interface WorkflowTrigger {
  kind: "event" | "schedule";
  label: string;
  detail?: string;
}

/** The triggers that start the workflow with that id. */
export function workflowTriggers(triggers: Trigger[], workflow: string): WorkflowTrigger[] {
  return triggers
    .filter((t) => t.workflow_id === workflow)
    .map((t) => ({ kind: t.every ? "schedule" : "event", label: t.every ? startedBy(t) : t.name, detail: t.every ? undefined : startedBy(t) }));
}
