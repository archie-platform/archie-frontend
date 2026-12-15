import type { Extension, FirstRun } from "@/lib/api";

/** One thing the operator still has to do before the dashboard does useful
 * work: the remaining first-run steps, in the order they matter. */
export type OnboardingStep = "model" | "extension" | "proposals";

/**
 * pendingSteps reads what is already set up from the reads the dashboard
 * already makes: a configured model alias, an installed extension that can
 * run, and the starter proposals that still wait for an answer. A finished
 * dashboard has no pending steps, so the card dismisses itself.
 */
export function pendingSteps(
  models: Record<string, { model?: string } | null | undefined>,
  extensions: Pick<Extension, "state" | "enabled">[],
  firstRun: Pick<FirstRun, "drafted" | "proposals"> | null | undefined,
): OnboardingStep[] {
  const steps: OnboardingStep[] = [];
  const hasModel = Object.values(models).some((model) => Boolean(model?.model));
  if (!hasModel) steps.push("model");
  const hasExtension = extensions.some((ext) => ext.state === "running" || ext.enabled);
  if (!hasExtension) steps.push("extension");
  const starters = firstRun?.drafted ? (firstRun.proposals ?? []).filter((p) => p.state === "pending").length : 0;
  if (starters > 0) steps.push("proposals");
  return steps;
}

/** pendingProposals counts the starter proposals still waiting for an answer. */
export function pendingProposals(firstRun: Pick<FirstRun, "drafted" | "proposals"> | null | undefined): number {
  if (!firstRun?.drafted) return 0;
  return (firstRun.proposals ?? []).filter((p) => p.state === "pending").length;
}
