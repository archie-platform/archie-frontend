import type { CatalogueVersion, Grants } from "@/lib/api";

export interface AuthorityCard {
  id: "network" | "env" | "credentials";
  title: string;
  /** Values the version grants; empty for unrestricted network access. */
  values: string[];
  /** What the grant allows. */
  effect: string;
  /** Whether the version adds to this grant over the default version. */
  changed: boolean;
}

/** One card per kind of authority a version holds. */
export function authorityCards(version: CatalogueVersion): AuthorityCard[] {
  const { grants, added_grants: added } = version;
  const cards: AuthorityCard[] = [
    {
      id: "network",
      title: "Network",
      values: grants.egress,
      effect: grants.egress.length ? "Can open connections to these hosts only." : "Can open connections to any address.",
      changed: added.egress.length > 0,
    },
  ];
  if (grants.env.length) {
    cards.push({ id: "env", title: "Environment", values: grants.env, effect: "Can read these environment variables.", changed: added.env.length > 0 });
  }
  if (grants.credentials.length) {
    cards.push({ id: "credentials", title: "Credentials", values: grants.credentials, effect: "Uses the machine credentials stored in these slots.", changed: added.credentials.length > 0 });
  }
  return cards;
}

/** Lists what an update adds to the accepted grants, one entry per kind. */
export function addedAuthority(added: Grants): string[] {
  return [
    ...(added.credentials.length ? [`New credential: ${added.credentials.join(", ")}`] : []),
    ...(added.egress.length ? [`New network access: ${added.egress.join(", ")}`] : []),
    ...(added.env.length ? [`New environment variable: ${added.env.join(", ")}`] : []),
  ];
}
