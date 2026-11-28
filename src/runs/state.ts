/** The Badge and StatusDot tone for a run, approval or effect state the server
 * reports. A state this build does not know reads as idle. */
export function stateTone(state: string): "ok" | "warn" | "danger" | "info" | "idle" {
  switch (state) {
    case "succeeded":
    case "approved":
    case "done":
    case "ran":
      return "ok";
    case "waiting":
    case "waiting_approval":
    case "parked":
    case "pending":
    case "unknown":
      return "warn";
    case "failed":
    case "denied":
    case "expired":
    case "refused":
      return "danger";
    case "running":
    case "queued":
      return "info";
    default:
      return "idle";
  }
}

/** A run state in words: "waiting_approval" reads "waiting approval". */
export function stateLabel(state: string): string {
  return state.replace(/_/g, " ");
}

/** Whether a run state is terminal: the run has ended and cannot be cancelled. */
export function ended(state: string): boolean {
  switch (state) {
    case "succeeded":
    case "failed":
    case "cancelled":
    case "declined":
      return true;
    default:
      return false;
  }
}
