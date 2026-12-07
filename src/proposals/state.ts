import { getAssertion } from "@/accounts/accounts";
import { api, ApiError, type Proposal, type ProposalAction, type ProposalState } from "@/lib/api";

export const STATES: { value: ProposalState; label: string }[] = [
  { value: "pending", label: "Waiting" },
  { value: "published", label: "Published" },
  { value: "approved", label: "Applying" },
  { value: "rejected", label: "Rejected" },
];

/** The word the tabs and the badges use for a state. */
export const proposalStateLabel = (state: ProposalState): string =>
  STATES.find((s) => s.value === state)?.label ?? state;

const KINDS: Record<Proposal["kind"], string> = {
  root_cause_fix: "Root-cause fix",
  trigger: "Trigger",
  workflow_change: "Workflow change",
  ceiling_raise: "Raised ceiling",
  policy_change: "Policy change",
};

export const kindLabel = (kind: Proposal["kind"]): string => KINDS[kind] ?? kind;

/** The Badge tone for a proposal's state. */
export function proposalTone(state: ProposalState): "ok" | "warn" | "danger" | "info" | "idle" {
  switch (state) {
    case "published":
      return "ok";
    case "pending":
      return "warn";
    case "approved":
      return "info";
    case "rejected":
      return "danger";
    default:
      return "idle";
  }
}

/** The Badge tone for how a proposed action ended. */
export function actionTone(state: ProposalAction["state"]): "ok" | "warn" | "danger" | "idle" {
  switch (state) {
    case "ran":
      return "ok";
    case "failed":
    case "refused":
      return "danger";
    case "unknown":
      return "warn";
    default:
      return "idle";
  }
}

/** Approves a proposal. The server asks for a fresh passkey assertion (428)
 * when one of its actions can't be undone; the person confirms with their
 * passkey and the approval is sent again with it. */
export async function approveProposal(id: string): Promise<Proposal> {
  try {
    return await api.approveProposal(id);
  } catch (cause) {
    if (!(cause instanceof ApiError) || cause.status !== 428) throw cause;
  }
  const confirmation = await api.beginProposalConfirmation(id);
  const credential = await getAssertion(confirmation.options);
  return api.approveProposal(id, { token: confirmation.token, credential });
}
