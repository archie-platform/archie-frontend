/**
 * Status vocabulary. The one place status colour is decided: a task state, a
 * gate result, a log level and a budget segment all draw from the same five
 * kinds, so the same colour always means the same thing wherever it appears.
 */
export type StatusKind = "ok" | "warn" | "danger" | "info" | "idle";

const STATUS_KINDS = new Set<string>(["ok", "warn", "danger", "info", "idle"]);

/** statusKindOf reads a tone the server names for a list status, so a row's
 * badge draws from the same five kinds. A tone this build does not know shows
 * as idle rather than failing to render. */
export function statusKindOf(tone: string): StatusKind {
  return STATUS_KINDS.has(tone) ? (tone as StatusKind) : "idle";
}
