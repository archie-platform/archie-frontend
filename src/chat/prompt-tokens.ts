import type { TokenInputValue } from "@ui-sdk/core/token-input";

/**
 * Serialises a TokenInputValue into the plain text sent in a chat turn. The
 * only token is a workflow, sent as `@<name>`.
 */
export function serializePromptValue(value: TokenInputValue): string {
  return value.map((segment) => (typeof segment === "string" ? segment : `@${segment.label}`)).join("");
}
