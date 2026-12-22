/**
 * The approvals settings form: what the page edits, and what it sends back.
 *
 * The server replaces all of the organisation settings on save, so a page that
 * edits some of them sends the rest as it read them. Held apart from the page
 * so the shape of a save can be tested without a browser.
 */
import type { OrgSettings } from "@/lib/api";

export interface BlackoutWindow {
  from: string;
  to: string;
  reason: string;
}

export interface TimingSettings {
  zone: string;
  /** 24-hour "HH:MM" times; both empty means every hour is a business hour. */
  start: string;
  end: string;
  /** Business days as mon to sun; empty means every day. */
  days: string[];
  blackouts: BlackoutWindow[];
}

/** What the approvals page edits. Everything else travels back untouched. */
export interface ApprovalsDraft {
  approval_deadline: string;
  propose_autonomy_after: number;
  default_owner: string;
  escalation: { account: string; deadline: string }[];
  frozen: boolean;
  recurrence_threshold: number;
  attempts_per_run: number;
  sandbox_agents_per_run: number;
  timing: TimingSettings;
}

/** The range the server accepts for propose_autonomy_after. One is the fewest
 * approvals that can be a row, and past a hundred no action type could ever
 * earn a proposal. */
export const AUTONOMY_RANGE = { min: 1, max: 100 } as const;
/** Incidents with one cause on one target before a root-cause proposal. */
export const RECURRENCE_RANGE = { min: 2, max: 100 } as const;
/** Steps an agent may take in one run. */
export const ATTEMPTS_RANGE = { min: 2, max: 200 } as const;
/** Sandboxed agents one run may start, across all its steps. */
export const SANDBOX_AGENTS_RANGE = { min: 1, max: 64 } as const;
export const DAYS = ["mon", "tue", "wed", "thu", "fri", "sat", "sun"] as const;

const clamp = (value: number, range: { min: number; max: number }): number => {
  if (!Number.isFinite(value)) return range.min;
  return Math.min(range.max, Math.max(range.min, Math.round(value)));
};

/** autonomyCount keeps a typed count inside the range the server accepts. */
export function autonomyCount(value: number): number {
  return clamp(value, AUTONOMY_RANGE);
}

export function recurrenceCount(value: number): number {
  return clamp(value, RECURRENCE_RANGE);
}

export function attemptsCount(value: number): number {
  return clamp(value, ATTEMPTS_RANGE);
}

export function sandboxAgentsCount(value: number): number {
  return clamp(value, SANDBOX_AGENTS_RANGE);
}

function timingOf(settings: OrgSettings): TimingSettings {
  const raw = (settings.timing ?? {}) as Partial<TimingSettings>;
  return {
    zone: raw.zone ?? "",
    start: raw.start ?? "",
    end: raw.end ?? "",
    days: [...(raw.days ?? [])],
    blackouts: (raw.blackouts ?? []).map((b) => ({ from: b.from, to: b.to, reason: b.reason ?? "" })),
  };
}

/** toDraft reads the settings into the fields the page edits. */
export function toDraft(settings: OrgSettings): ApprovalsDraft {
  return {
    approval_deadline: settings.approval_deadline,
    propose_autonomy_after: autonomyCount(Number(settings.propose_autonomy_after ?? AUTONOMY_RANGE.min)),
    default_owner: settings.default_owner,
    escalation: settings.escalation.map((step) => ({ ...step })),
    frozen: settings.frozen === true,
    recurrence_threshold: recurrenceCount(Number(settings.recurrence_threshold ?? RECURRENCE_RANGE.min)),
    attempts_per_run: attemptsCount(Number(settings.attempts_per_run ?? ATTEMPTS_RANGE.min)),
    sandbox_agents_per_run: sandboxAgentsCount(Number(settings.sandbox_agents_per_run ?? SANDBOX_AGENTS_RANGE.min)),
    timing: timingOf(settings),
  };
}

/** toPayload is the save: the edited fields over the settings as they were read. */
export function toPayload(saved: OrgSettings, draft: ApprovalsDraft): OrgSettings {
  return {
    ...saved,
    ...draft,
    propose_autonomy_after: autonomyCount(draft.propose_autonomy_after),
    recurrence_threshold: recurrenceCount(draft.recurrence_threshold),
    attempts_per_run: attemptsCount(draft.attempts_per_run),
    sandbox_agents_per_run: sandboxAgentsCount(draft.sandbox_agents_per_run),
  };
}

/** blackoutInput formats an ISO instant as the local datetime-local value. */
export function blackoutInput(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime()) || date.getFullYear() <= 1) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}T${pad(date.getHours())}:${pad(date.getMinutes())}`;
}

/** blackoutIso is the reverse: local datetime-local input to the wire's instant. */
export function blackoutIso(local: string): string {
  const date = new Date(local);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}
