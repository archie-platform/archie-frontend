import type { StatusKind } from "@/lib/status";

/** An org the caller belongs to, with their own org-wide role. `version` is the
 * revision a rename is guarded by. */
export interface Org {
  id: string;
  name: string;
  version: number;
  role?: Role;
}

/** A workspace as the org's caller sees it. `version` guards a rename. */
export interface OrgWorkspace {
  id: string;
  org_id: string;
  name: string;
  environment?: string;
  version: number;
}

/** One appended name change: the organisation itself, or one of its workspaces. */
export interface OrgEvent {
  id: number;
  kind: "org" | "workspace";
  workspace_id?: string;
  actor_id: string;
  actor_name: string;
  old_name: string;
  new_name: string;
  at: string;
}

export type Role = "owner" | "admin" | "developer" | "viewer";

/** The roles the domain accepts, in descending authority. */
export const ROLES: Role[] = ["owner", "admin", "developer", "viewer"];

/** How a role reads wherever the dashboard offers one. */
export const ROLE_LABELS: Record<Role, string> = {
  owner: "Owner",
  admin: "Admin",
  developer: "Developer",
  viewer: "Viewer",
};

/** How an identity's kind reads in a row. */
export const KIND_LABELS: Record<string, string> = {
  user: "User",
  bot: "Bot",
  service_account: "Service account",
  system: "System",
};

/** How each membership state reads in a row, with the badge tone that carries
 * it. A state this build does not know falls back in the page. */
export const MEMBER_STATUS: Record<string, { label: string; tone: StatusKind }> = {
  active: { label: "Active", tone: "ok" },
  suspended: { label: "Suspended", tone: "warn" },
  retired: { label: "Retired", tone: "idle" },
};

/** An identity that can be added to the org as a member. */
export interface Candidate {
  id: string;
  kind: string;
  display_name: string;
}

export interface Member {
  identity_id: string;
  kind: string;
  display_name: string;
  workspace_id?: string;
  role: Role;
  /** The identity's lifecycle; a suspended member keeps the role but cannot act. */
  status: "active" | "suspended" | "retired";
  last_sign_in?: string;
}
