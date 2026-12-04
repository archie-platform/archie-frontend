import type { SettingField, SettingFieldItem } from "@/lib/api";

type SettingSchemaNode = SettingField | SettingFieldItem;

export type SettingValueRead =
  | { valid: true; value: unknown }
  | { valid: false; message: string };

function schemaLabel(spec: SettingSchemaNode): string {
  if ("label" in spec && spec.label) return spec.label;
  if ("key" in spec && spec.key) return spec.key;
  return "Setting";
}

function isRequired(spec: SettingSchemaNode): boolean {
  return "required" in spec && spec.required === true;
}

function isSecret(spec: SettingSchemaNode): boolean {
  return "secret" in spec && spec.secret === true;
}

function isBlankScalarDraft(spec: SettingSchemaNode, value: unknown): boolean {
  const type = spec.type;
  return (type === "number" || type === "select" || type === "string" || type === "text" || type === "duration" || type === undefined || type === "")
    && typeof value === "string"
    && value.trim() === "";
}

/** Object settings and typed lists use compact JSON at the API boundary. */
export function isStructuredSetting(spec: Pick<SettingSchemaNode, "type" | "items">): boolean {
  return spec.type === "object" || (spec.type === "list" && !!spec.items);
}

function valueError(spec: SettingSchemaNode, value: unknown, path: string): string | undefined {
  if (isSecret(spec)) return `${path} uses an unsupported nested secret setting.`;
  if (spec.type === "object") {
    if (!value || typeof value !== "object" || Array.isArray(value)) return `${path} must be a JSON object.`;
    const object = value as Record<string, unknown>;
    const declared = new Map((spec.fields ?? []).map((field) => [field.key, field]));
    for (const key of Object.keys(object)) {
      if (!declared.has(key)) return `${path} has an undeclared property ${key}.`;
    }
    for (const field of spec.fields ?? []) {
      const child = object[field.key];
      if (child === undefined) continue;
      const issue = valueError(field, child, `${path} · ${schemaLabel(field)}`);
      if (issue) return issue;
    }
    return undefined;
  }
  if (spec.type === "list" && spec.items) {
    if (!Array.isArray(value)) return `${path} must be a JSON array.`;
    for (const [index, item] of value.entries()) {
      if (isBlankScalarDraft(spec.items, item)) continue;
      const issue = valueError(spec.items, item, `${path} row ${index + 1}`);
      if (issue) return issue;
    }
    return undefined;
  }
  if (spec.type === "number") {
    if (isRequired(spec) && typeof value === "string" && value.trim() === "") return undefined;
    return typeof value === "number" && Number.isFinite(value) ? undefined : `${path} must be a JSON number.`;
  }
  if (spec.type === "boolean") return typeof value === "boolean" ? undefined : `${path} must be a JSON boolean.`;
  if (typeof value !== "string") return `${path} must be a JSON string.`;
  if (spec.type === "select" && !(spec.options ?? []).includes(value)) return `${path} must be one of the declared choices.`;
  return undefined;
}

/** Missing required values are incomplete drafts, not malformed stored JSON. */
export function requiredSettingIssue(spec: SettingSchemaNode, value: unknown, present = true): string | undefined {
  const path = schemaLabel(spec);
  if (isRequired(spec) && (
    !present
    || (typeof value === "string" && value.trim() === "")
    || (spec.type === "list" && !!spec.items && Array.isArray(value) && value.length === 0)
  )) {
    return `${path} is required.`;
  }
  if (spec.type === "object" && value && typeof value === "object" && !Array.isArray(value)) {
    const object = value as Record<string, unknown>;
    for (const field of spec.fields ?? []) {
      const issue = requiredSettingIssue(field, object[field.key], Object.hasOwn(object, field.key));
      if (issue) return `${path} · ${issue}`;
    }
  }
  if (spec.type === "list" && spec.items && Array.isArray(value)) {
    for (const [index, item] of value.entries()) {
      if (isBlankScalarDraft(spec.items, item)) return `${path} row ${index + 1} must not be empty.`;
      const issue = requiredSettingIssue(spec.items, item);
      if (issue) return `${path} row ${index + 1} · ${issue}`;
    }
  }
  return undefined;
}

/** Parse without coercing malformed JSON or mismatched object/list containers. */
export function readSettingValue(spec: SettingSchemaNode, original: string, present = true): SettingValueRead {
  if (!isStructuredSetting(spec)) return { valid: true, value: original };
  if (!present && original === "") return { valid: true, value: spec.type === "list" ? [] : {} };
  let value: unknown;
  try {
    value = JSON.parse(original) as unknown;
  } catch {
    return { valid: false, message: "Stored value is not valid JSON." };
  }
  const issue = valueError(spec, value, schemaLabel(spec));
  return issue ? { valid: false, message: `Stored value is invalid: ${issue}` } : { valid: true, value };
}

export function serializeSettingValue(spec: SettingSchemaNode, value: unknown): string {
  if (isStructuredSetting(spec)) return JSON.stringify(value ?? (spec.type === "list" ? [] : {}));
  if (spec.type === "list" && Array.isArray(value)) return value.map(String).join(",");
  return value == null ? "" : String(value);
}
