/**
 * What waits on a person.
 *
 * Three served reads answer it: an approval request that is still pending, a
 * run a step parked, and a proposal an operator has to approve or reject. The
 * shell counts them and the dashboard lists them, so the rule lives here rather
 * than in either.
 */
import type { Approval, Proposal, Run } from "./api";

/** waitsOnPerson reports whether one read answered something that waits. */
export function waitsOnPerson(approval?: Pick<Approval, "state">, run?: Pick<Run, "state">): boolean {
  return approval?.state === "pending" || run?.state === "parked";
}

/** proposalWaits reports whether a proposal still needs someone's answer. */
export function proposalWaits(proposal?: Pick<Proposal, "state">): boolean {
  return proposal?.state === "pending";
}

/** needsAttention counts what waits: pending approvals, parked runs and pending
 * proposals. */
export function needsAttention(
  approvals: Pick<Approval, "state">[] | undefined,
  runs: Pick<Run, "state">[] | undefined,
  proposals: Pick<Proposal, "state">[] | undefined = [],
): number {
  const pending = (approvals ?? []).filter((a) => waitsOnPerson(a, undefined)).length;
  const parked = (runs ?? []).filter((r) => waitsOnPerson(undefined, r)).length;
  const open = (proposals ?? []).filter((p) => proposalWaits(p)).length;
  return pending + parked + open;
}

/** needsAttentionAction returns the card header link for Needs attention:
 * "All proposals" when pending proposals are present, otherwise null so the
 * card never links to Runs. */
export function needsAttentionAction(
  items: readonly { kind: "approval" | "run" | "proposal" }[],
): { label: string; to: "/proposals" } | null {
  if (items.some((item) => item.kind === "proposal")) {
    return { label: "All proposals", to: "/proposals" };
  }
  return null;
}
