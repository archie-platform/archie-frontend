import type { Approval, RunAction } from "@/lib/api";

/** Whether a request covers a sequence: more than one action, in the order it
 * lists them. */
export function coversSequence(approval: Approval): boolean {
  return (approval.steps?.length ?? 0) > 1;
}

/** One action of a sequence, and what became of it. */
export interface CoveredStep {
  decisionId: string;
  /** Its place in the sequence, from 1. */
  position: number;
  action: string;
  target: string;
  level: string;
  /** "ran", "failed", "unknown", "refused" or "not run", empty while the
   * sequence has not reached the step. */
  state: string;
  /** Why it didn't run, when the run recorded a reason for this action. */
  detail: string;
  /** The installation that acted, when the server resolved one. */
  installation?: { id: string; scope: string };
}

/** coveredSteps orders a request's actions and says what became of each. An
 * action that failed, is unconfirmed, or no longer matches its approval stops
 * the sequence, so the actions after it never run. ended is whether the run
 * has finished. */
export function coveredSteps(request: Approval, actions: RunAction[], ended: boolean): CoveredStep[] {
  const byDecision = new Map(actions.map((action) => [action.decision.id, action]));
  const steps: CoveredStep[] = (request.steps ?? []).map((step, index) => {
    const action = byDecision.get(step.decision_id);
    let state = "";
    let detail = "";
    if (action?.effect) {
      state = action.effect.state;
      detail = action.effect.error ?? "";
    } else if (action?.rejudged) {
      // Judged again just before it ran, and the answer doesn't match what the
      // person approved.
      state = action.rejudged.level === "never" ? "refused" : "not run";
      detail = action.rejudged.reason ?? action.stop ?? "";
    }
    return {
      decisionId: step.decision_id,
      position: index + 1,
      action: step.action,
      target: step.target,
      level: step.level,
      state,
      detail,
      installation: action?.decision.action.installation,
    };
  });
  // A request nobody approved runs none of its actions.
  let stopped = request.state === "denied" || request.state === "expired";
  for (const step of steps) {
    if (stopped) {
      step.state = "not run";
      step.detail = "";
      continue;
    }
    if (step.state === "" && ended) step.state = "not run";
    if (step.state !== "" && step.state !== "ran") stopped = true;
  }
  return steps;
}
