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
  const egress = version.grants.egress ?? [];
  const env = version.grants.env ?? [];
  const credentials = version.grants.credentials ?? [];
  const added = version.added_grants;
  const cards: AuthorityCard[] = [
    {
      id: "network",
      title: "Network",
      values: egress,
      effect: egress.length ? "Can open connections to these hosts only." : "Can open connections to any address.",
      changed: (added.egress ?? []).length > 0,
    },
  ];
  if (env.length) {
    cards.push({ id: "env", title: "Environment", values: env, effect: "Can read these environment variables.", changed: (added.env ?? []).length > 0 });
  }
  if (credentials.length) {
    cards.push({ id: "credentials", title: "Credentials", values: credentials, effect: "Uses the machine credentials stored in these slots.", changed: (added.credentials ?? []).length > 0 });
  }
  return cards;
}

/** Lists what an update adds to the accepted grants, one entry per kind. */
export function addedAuthority(added: Grants): string[] {
  const egress = added.egress ?? [];
  const env = added.env ?? [];
  const credentials = added.credentials ?? [];
  return [
    ...(credentials.length ? [`New credential: ${credentials.join(", ")}`] : []),
    ...(egress.length ? [`New network access: ${egress.join(", ")}`] : []),
    ...(env.length ? [`New environment variable: ${env.join(", ")}`] : []),
  ];
}
