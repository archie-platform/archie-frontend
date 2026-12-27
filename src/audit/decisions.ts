/** Access decisions as the dashboard reads them from /api/access/decisions:
 * one recorded outcome, coalesced per minute into a count. */
/** One policy that decided a request, with the level whose policy set evaluated it. */
export interface AccessPolicyDecider {
  id: string;
  level: string;
}

export interface AccessDecision {
  principal: string;
  org: string;
  action: string;
  kind: string;
  resource: string;
  outcome: "allowed" | "denied";
  level: string;
  policies: AccessPolicyDecider[] | null;
  at: string;
  count: number;
}

export interface AccessDecisionsResponse {
  decisions: AccessDecision[];
  /** Whether older decisions match beyond this page. */
  more: boolean;
}

/** The resource column: the kind and id together, or just the kind. */
export function decisionResource(d: AccessDecision): string {
  return d.resource ? `${d.kind}/${d.resource}` : d.kind;
}
