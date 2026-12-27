import { defineStore } from "pinia";
import { ref } from "vue";

import { api } from "../lib/api.ts";
import type { Org, User } from "../org/org.ts";

interface OrgList {
  orgs: Org[];
  current: string;
  instance_admin: boolean;
}

/** The orgs the caller can see, the one the Org area shows, and the users of
 * each. Read once and shared: every Org tab draws the same header, so a
 * per-mount fetch would flash it on every switch. */
export const useOrgStore = defineStore("org", () => {
  const orgs = ref<Org[]>([]);
  const instanceAdmin = ref(false);
  /** The org the caller belongs to; Access and Tokens always read this one. */
  const homeOrg = ref("");
  /** The org the Org area shows; an instance admin can point it elsewhere. */
  const org = ref<Org | null>(null);
  let pending: Promise<void> | null = null;
  const usersByOrg = ref(new Map<string, User[]>());
  const userReads = new Map<string, Promise<User[]>>();

  function readUsers(id: string, refresh = false): Promise<User[]> {
    if (!id) return Promise.resolve([]);
    const current = userReads.get(id);
    if (current && !refresh) return current;
    // users is canonical; members is the deprecated alias during the window.
    const read = api.orgUsers<{ users: User[] | null; members?: User[] | null }>(id).then((response) => {
      const users = response.users ?? response.members ?? [];
      if (userReads.get(id) === read) usersByOrg.value.set(id, users);
      return users;
    });
    userReads.set(id, read);
    return read;
  }

  /** loadOrg reads the org list; reload refetches it after an org is created. */
  function loadOrg(reload = false): Promise<void> {
    if (org.value && !reload) return Promise.resolve();
    if (pending) return pending;
    pending = api
      .orgs<OrgList>()
      .then((response) => {
        orgs.value = response.orgs;
        instanceAdmin.value = response.instance_admin;
        homeOrg.value = response.current;
        const keep = org.value?.id ?? response.current;
        org.value = response.orgs.find((o) => o.id === keep) ?? response.orgs[0] ?? null;
      })
      .finally(() => {
        pending = null;
      });
    return pending;
  }

  /** viewOrg points the Org area at another org; only an instance admin lists more than one. */
  function viewOrg(id: string): void {
    org.value = orgs.value.find((o) => o.id === id) ?? org.value;
  }

  /** renameOrg changes the open org's display name and keeps the shared list
   * in step, so the breadcrumb and every tab show the name without a reload. */
  async function renameOrg(name: string): Promise<void> {
    const current = org.value;
    if (!current) throw new Error("no organisation is open");
    const updated = (await api.renameOrg<{ org: Org }>(current.id, {
      name,
      expected_version: current.version,
    })).org;
    const at = orgs.value.findIndex((o) => o.id === updated.id);
    if (at >= 0) orgs.value[at] = { ...orgs.value[at], ...updated };
    org.value = { ...current, ...updated };
  }

  return {
    orgs,
    instanceAdmin,
    homeOrg,
    org,
    loadOrg,
    usersByOrg,
    readUsers,
    viewOrg,
    renameOrg,
  };
});
