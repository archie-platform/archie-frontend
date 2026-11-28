// The lifecycle statuses the dashboard draws, and the severity and "needs you"
// grouping each one carries. The single binary serves no catalogue for these,
// so this snapshot is the vocabulary; a status it doesn't list renders as its
// own id with an idle pill.

/** A lifecycle status as the dashboard draws it. */
export interface StatusMeta {
  id: string;
  label: string;
  kind: string;
  needs_attention?: boolean;
}

export const DEFAULT_STATUSES: StatusMeta[] = [
  { id: "queued", label: "Queued", kind: "idle" },
  { id: "running", label: "Running", kind: "info" },
  {
    id: "waiting_approval",
    label: "Waiting for approval",
    kind: "warn",
    needs_attention: true,
  },
  { id: "pr_open", label: "In review", kind: "ok" },
  { id: "merged", label: "Merged", kind: "ok" },
  { id: "completed", label: "Done", kind: "ok" },
  { id: "parked", label: "Blocked", kind: "warn", needs_attention: true },
  { id: "dead", label: "Stopped: retry cap", kind: "danger" },
  { id: "rejected", label: "Rejected", kind: "danger" },
  { id: "closed_wont_do", label: "Won't do", kind: "idle" },
];
