import type { Extension, FirstRun } from "@/lib/api";

/** The first-run steps this dashboard can judge for itself; the server's
 * health report supplies the rest (such as a missing model). */
export type OnboardingStep = "extension" | "proposals";

/**
 * pendingSteps reads what is already set up from the reads the dashboard
 * already makes: an installed extension that can run, and the starter
 * proposals that still wait for an answer. A finished dashboard has no
 * pending steps, so the card dismisses itself.
 */
export function pendingSteps(
  extensions: Pick<Extension, "state" | "enabled">[],
  firstRun: Pick<FirstRun, "drafted" | "proposals"> | null | undefined,
): OnboardingStep[] {
  const steps: OnboardingStep[] = [];
  const hasExtension = extensions.some((ext) => ext.state === "running" || ext.enabled);
  if (!hasExtension) steps.push("extension");
  if (pendingProposals(firstRun) > 0) steps.push("proposals");
  return steps;
}

/** pendingProposals counts the starter proposals still waiting for an answer. */
export function pendingProposals(firstRun: Pick<FirstRun, "drafted" | "proposals"> | null | undefined): number {
  if (!firstRun?.drafted) return 0;
  return (firstRun.proposals ?? []).filter((p) => p.state === "pending").length;
}
