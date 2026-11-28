/**
 * Status vocabulary. The one place status colour is decided: a task state, a
 * gate result, a log level and a budget segment all draw from the same five
 * kinds, so the same colour always means the same thing wherever it appears.
 */
export type StatusKind = "ok" | "warn" | "danger" | "info" | "idle";
