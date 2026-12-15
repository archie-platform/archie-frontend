import type { Alert } from "@/lib/api";

/** The server's alert vocabulary, typed so a contract change stops this file
 * compiling instead of leaving a stale state or severity in a control. */
export type AlertState = Alert["state"];
export type AlertSeverity = Alert["severity"];

export const ALERT_STATES: AlertState[] = ["open", "acknowledged", "suppressed", "resolved"];
export const ALERT_SEVERITIES: AlertSeverity[] = ["critical", "high", "medium", "low", "info"];

export type Tone = "ok" | "warn" | "danger" | "info" | "idle" | "outline";

export function alertStateLabel(state: string): string {
  return state ? state.charAt(0).toUpperCase() + state.slice(1) : "Unknown";
}

export function alertSeverityLabel(severity: string): string {
  return severity ? severity.charAt(0).toUpperCase() + severity.slice(1) : "Unknown";
}

export function alertStateTone(state: AlertState): Tone {
  switch (state) {
    case "open":
      return "warn";
    case "acknowledged":
      return "info";
    case "resolved":
      return "ok";
    default:
      return "idle";
  }
}

export function alertSeverityTone(severity: AlertSeverity): Tone {
  switch (severity) {
    case "critical":
      return "danger";
    case "high":
    case "medium":
      return "warn";
    case "low":
      return "idle";
    default:
      return "outline";
  }
}

/** The lifecycle transitions the server accepts from each state: acknowledge
 * only an open alert, reopen an acknowledged or suppressed one, and suppress an
 * unresolved one. Nothing changes a resolved alert by hand. */
export function canAcknowledge(state: AlertState): boolean {
  return state === "open";
}

export function canReopen(state: AlertState): boolean {
  return state === "acknowledged" || state === "suppressed";
}

export function canSuppress(state: AlertState): boolean {
  return state === "open" || state === "acknowledged";
}

/** suppressUntilInput formats a future time (default an hour from now) as the
 * datetime-local value the suppress dialog edits. */
export function suppressUntilInput(from: Date = new Date(Date.now() + 3_600_000)): string {
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${from.getFullYear()}-${pad(from.getMonth() + 1)}-${pad(from.getDate())}T${pad(from.getHours())}:${pad(from.getMinutes())}`;
}

/** suppressUntilIso is the reverse: the local input to the wire's instant. */
export function suppressUntilIso(local: string): string {
  const date = new Date(local);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString();
}
