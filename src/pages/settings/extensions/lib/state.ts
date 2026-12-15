import { stateLabel } from "@/runs/state";

/** An extension's state in the wording a badge shows: "running" reads "Running". */
export function stateText(state: string): string {
  const text = stateLabel(state);
  return text.charAt(0).toUpperCase() + text.slice(1);
}
