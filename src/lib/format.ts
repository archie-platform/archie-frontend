/**
 * Display formatting shared across the dashboard pages. Pure functions: no
 * DOM, no framework.
 */

/** Humanised relative time: "2 min ago". Raw timestamps make people do maths. */
export function ago(value: string | number | Date | null | undefined): string {
  if (!value) return "–";
  const then = value instanceof Date ? value : new Date(value);
  const secs = Math.floor((Date.now() - then.getTime()) / 1000);
  if (!Number.isFinite(secs)) return "–";
  if (secs < 45) return "just now";
  const units: Array<[string, number]> = [
    ["min", 60],
    ["hr", 3600],
    ["day", 86400],
    ["wk", 604800],
  ];
  let label = "min";
  let size = 60;
  for (const [l, s] of units) {
    if (secs >= s) [label, size] = [l, s];
  }
  const n = Math.floor(secs / size);
  return `${n} ${label}${n === 1 ? "" : "s"} ago`;
}

/** Compact number: 2_400_000 -> "2.4M". Long digit strings do not scan. */
export function compact(n: number | null | undefined): string {
  if (n == null || Number.isNaN(n)) return "–";
  return new Intl.NumberFormat(undefined, {
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(n);
}

/** A cost in US dollars: "$1.23", and "$0.0023" for a sub-cent amount. A null
 * cost means work that could not be priced, not free work, so it reads as an em dash
 * rather than "$0". */
export function usd(value: number | null | undefined): string {
  if (value == null || !Number.isFinite(value)) return "\u2014";
  return new Intl.NumberFormat(undefined, {
    style: "currency",
    currency: "USD",
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(value);
}

/** An exact date and time in zone, or in the browser's zone when zone is empty. */
export function exactTime(value: Date, zone: string): string {
  return value.toLocaleString(undefined, zone ? { timeZone: zone, timeZoneName: "short" } : undefined);
}

/** A time of day in zone, or in the browser's zone when zone is empty: "14:03:22". */
export function shortTime(value: string | number | Date, zone = ""): string {
  const d = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(d.getTime())) return "--:--:--";
  return d.toLocaleTimeString(undefined, { hour12: false, ...(zone ? { timeZone: zone } : {}) });
}

/** The one duration formatter every view uses: "under 1 s", "41 s", "41 min 41 s",
 *  "2 h 3 min". Empty string when there is no duration. */
export function duration(milliseconds: unknown): string {
  const ms = Number(milliseconds);
  if (!Number.isFinite(ms) || ms < 0) return "";
  if (ms < 1000) return "under 1 s";
  const seconds = ms / 1000;
  // Under 60s: 1 dp when seconds < 10, 0 dp otherwise (40.6 s, but 41 s).
  if (seconds < 60) return `${seconds.toFixed(seconds < 10 ? 1 : 0)} s`;
  const roundedSeconds = Math.round(seconds);
  const minutes = Math.floor(roundedSeconds / 60);
  const remSec = roundedSeconds % 60;
  if (minutes < 60)
    return remSec === 0 ? `${minutes} min` : `${minutes} min ${remSec} s`;
  const hours = Math.floor(minutes / 60);
  const remMin = minutes - hours * 60;
  return remMin === 0 ? `${hours} h` : `${hours} h ${remMin} min`;
}

/** emptyValue reports whether a JSON value is null, an empty string, an empty
 * array or an empty object. */
export function emptyValue(value: unknown): boolean {
  if (value == null || value === "") return true;
  if (Array.isArray(value)) return value.length === 0;
  return typeof value === "object" && Object.keys(value).length === 0;
}
