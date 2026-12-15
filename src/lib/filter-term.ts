/** The comparisons a structured condition offers, in the list's vocabulary. */
export const FILTER_OPERATORS = ["is", "is not", "contains"] as const;
export type FilterOperator = (typeof FILTER_OPERATORS)[number];

/** conditionFor writes one structured condition as the sys_query term the
 * server parses, or an empty string when the field or value is missing. */
export function conditionFor(field: string, operator: FilterOperator, value: string): string {
  const f = field.trim();
  const v = value.trim();
  if (!f || !v) return "";
  switch (operator) {
    case "is":
      return `${f}=${v}`;
    case "is not":
      return `${f}!=${v}`;
    case "contains":
      return `${f}LIKE${v}`;
  }
}

