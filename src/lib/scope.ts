import type { ExtensionScope } from "./api";

/** How each owning scope reads on a row, a badge or a picker. */
export const SCOPE_LABELS: Record<ExtensionScope, string> = {
  instance: "Instance",
  org: "Organisation",
  person: "Person",
};

export function scopeLabel(scope: string): string {
  return SCOPE_LABELS[scope as ExtensionScope] ?? scope;
}
