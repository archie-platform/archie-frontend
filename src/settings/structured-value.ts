// A structured setting (an object, or a list of objects) travels as a JSON
// string in the same string map as every other setting. The controls convert
// here, so one field of an object stays a plain string and the form stays
// typed.

/** textFromValue is the text a control shows for a stored value. */
export function textFromValue(value: unknown): string {
  if (value === undefined || value === null) return "";
  return typeof value === "string" ? value : JSON.stringify(value);
}

/** The wire kind a control's text stands for, so a value inside JSON is written
 * as the number or boolean the server validates it as. */
export function wireKind(type: string | undefined, hasItems: boolean): string {
  const kind = type ?? "string";
  return kind === "object" || (kind === "list" && hasItems) ? "json" : kind;
}

/** valueFromText is the stored value a control's text stands for. Empty text
 * stores nothing. `kind` is the field's wire kind, from wireKind. */
export function valueFromText(text: string, kind = "string"): unknown {
  if (!text.trim()) return undefined;
  switch (kind) {
    case "json":
      try {
        return JSON.parse(text) as unknown;
      } catch {
        // Keep what was typed: the server reports the parse error beside the field.
        return text;
      }
    case "number":
      return Number.isNaN(Number(text)) ? text : Number(text);
    case "boolean":
      return text === "true";
    default:
      return text;
  }
}

/** decodeObject reads an object setting. Text that isn't a JSON object (empty,
 * unparseable, or left over from a scalar setting) starts empty. */
export function decodeObject(text: string): Record<string, unknown> {
  try {
    const value = JSON.parse(text) as unknown;
    return typeof value === "object" && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
  } catch {
    return {};
  }
}

/** encodeObject writes an object setting, leaving out fields that hold nothing
 * so a blank control doesn't send an empty string. */
export function encodeObject(values: Record<string, unknown>): string {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(values)) {
    if (holds(value)) out[key] = value;
  }
  return Object.keys(out).length ? JSON.stringify(out) : "";
}

/** decodeList reads a list setting: rows of objects, or rows of plain values. */
export function decodeList(text: string): unknown[] {
  try {
    const value = JSON.parse(text) as unknown;
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

/** encodeList writes a list setting. A row the operator added stays even while
 * it is blank, so the server names the row that needs filling in. */
export function encodeList(values: unknown[]): string {
  return values.length ? JSON.stringify(values) : "";
}

/** holds reports whether a value carries something: blank text, an empty list
 * and an object of nothing don't. */
function holds(value: unknown): boolean {
  if (value === undefined || value === null) return false;
  if (typeof value === "string") return value.trim() !== "";
  if (Array.isArray(value)) return value.length > 0;
  if (typeof value === "object") return Object.values(value as Record<string, unknown>).some(holds);
  return true;
}
