/**
 * The approvals settings form: what the page edits, and what it sends back.
 *
 * The server replaces all of the organisation settings on save, so a page that
 * edits three of them sends the rest as it read them. Held apart from the page
 * so the shape of a save can be tested without a browser.
 */
import type { OrgSettings } from "@/lib/api";

/** What the approvals page edits. Everything else travels back untouched. */
export interface ApprovalsDraft {
  approval_deadline: string;
  propose_autonomy_after: number;
  default_owner: string;
  escalation: { account: string; deadline: string }[];
}

/**
 * The range the server accepts for propose_autonomy_after. One is the fewest
 * approvals that can be a row, and past a hundred no action type could ever
 * earn a proposal.
 */
export const AUTONOMY_RANGE = { min: 1, max: 100 } as const;

/** autonomyCount keeps a typed count inside the range the server accepts. */
export function autonomyCount(value: number): number {
  if (!Number.isFinite(value)) return AUTONOMY_RANGE.min;
  return Math.min(AUTONOMY_RANGE.max, Math.max(AUTONOMY_RANGE.min, Math.round(value)));
}

/** toDraft reads the settings into the fields the page edits. */
export function toDraft(settings: OrgSettings): ApprovalsDraft {
  return {
    approval_deadline: settings.approval_deadline,
    propose_autonomy_after: autonomyCount(Number(settings.propose_autonomy_after ?? AUTONOMY_RANGE.min)),
    default_owner: settings.default_owner,
    escalation: settings.escalation.map((step) => ({ ...step })),
  };
}

/** toPayload is the save: the edited fields over the settings as they were read. */
export function toPayload(saved: OrgSettings, draft: ApprovalsDraft): OrgSettings {
  return {
    ...saved,
    ...draft,
    propose_autonomy_after: autonomyCount(draft.propose_autonomy_after),
  };
}
