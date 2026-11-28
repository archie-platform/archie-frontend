/**
 * What waits on a person.
 *
 * Two served reads answer it: an approval request that is still pending, and a
 * run a step parked. The shell counts them and the dashboard lists them, so the
 * rule lives here rather than in either.
 */
import type { Approval, Run } from "./api";

/** waitsOnPerson reports whether one read answered something that waits. */
export function waitsOnPerson(approval?: Pick<Approval, "state">, run?: Pick<Run, "state">): boolean {
  return approval?.state === "pending" || run?.state === "parked";
}

/** needsAttention counts what waits: pending approvals plus parked runs. */
export function needsAttention(
  approvals: Pick<Approval, "state">[] | undefined,
  runs: Pick<Run, "state">[] | undefined,
): number {
  const pending = (approvals ?? []).filter((a) => waitsOnPerson(a, undefined)).length;
  const parked = (runs ?? []).filter((r) => waitsOnPerson(undefined, r)).length;
  return pending + parked;
}
