<script setup lang="ts">
definePage({
  name: "org-members",
  meta: {
    section: "org_members",
    label: "Users",
    navPath: "/org",
    description: "People in the organisation and their roles.",
  },
});

import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import ActionError from "@/components/ui/action-error/ActionError.vue";
import { ReadError } from "@/components/ui/read-error";
import PageHeader from "@/base/PageHeader.vue";
import CreateAccount from "@/accounts/CreateAccount.vue";
import { Section } from "@/components/ui/section";
import { computed, ref, watch } from "vue";
import { useRoute } from "vue-router";
import { Pause, Play, Plus, Trash2 } from "@lucide/vue";

import { Badge } from "@/components/ui/badge";
import { Timestamp } from "@/components/ui/timestamp";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Skeleton } from "@/components/ui/skeleton";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { MoreMenu } from "@/components/ui/more-menu";
import { api, describeError } from "@/lib/api";
import { errors } from "@/copy/errors";
import { useOrgStore } from "@/stores/org";
import { KIND_LABELS, ROLE_LABELS, ROLES, USER_STATUS, type Candidate, type Role, type User } from "@/org/org";
import UserReference from "@/org/UserReference.vue";

/**
 * The org's users and the role each holds. A role is org-wide, or scoped to
 * one workspace when the row names one; changing a role or removing a user
 * touches exactly that assignment.
 */
const users = ref<User[]>([]);
const candidates = ref<Candidate[]>([]);
const error = ref("");
const loadError = ref("");
const loading = ref(true);
const busy = ref("");
const identities = useOrgStore();
const route = useRoute();
// Legacy bookmarks still arrive with ?member=; no link produces it now.
const selected = computed(() => typeof route.query.member === "string" ? route.query.member : "");
const focused = computed(() => !!selected.value);
const org = computed(() => selected.value && typeof route.query.org === "string"
  ? identities.orgs.find((entry) => entry.id === route.query.org)
  : identities.org);
const visibleUsers = computed(() => selected.value
  ? users.value.filter((user) => user.identity_id === selected.value && user.kind === "user")
  : users.value);

const picked = ref("");
const pickedRole = ref<Role>("viewer");
// A person who has not signed in yet, named by email or by the provider's
// subject. Adding an address reserves it: a local account made with that
// address takes over the identity, or the provider's first assertion of it.
const person = ref("");
const personRole = ref<Role>("viewer");
const pending = ref<User | null>(null);
const statusOf = (user: User) =>
  USER_STATUS[user.status] ?? { label: user.status || "–", tone: "idle" as const };

// The same columns the Runs and Guards tables wear: the user and the role
// stay put, the rest the operator can pick, and narrow screens drop the
// widest ones rather than scrolling sideways.
const columns: DataTableColumn<User>[] = [
  { id: "user", label: "User", fixed: true, width: "auto" },
  { id: "kind", label: "Kind", width: "7rem", hide: "sm" },
  { id: "workspace", label: "Workspace", width: "11rem", hide: "md" },
  { id: "role", label: "Role", fixed: true, width: "10rem" },
  { id: "status", label: "Status", width: "7rem", hide: "sm" },
  { id: "last-sign-in", label: "Last sign-in", width: "9rem", hide: "md" },
];

let loadRevision = 0;
async function load(): Promise<void> {
  if (!org.value) return;
  const id = org.value.id;
  const revision = ++loadRevision;
  try {
    const [list, offered] = await Promise.all([
      identities.readUsers(id, true),
      focused.value ? null : api.orgUserCandidates<{ identities: Candidate[] }>(id),
    ]);
    if (revision !== loadRevision) return;
    users.value = list;
    candidates.value = offered?.identities ?? [];
    loadError.value = "";
  } catch (cause) {
    if (revision === loadRevision) loadError.value = describeError(cause, errors.common.unknown);
  }
}

watch([() => org.value?.id, focused], async ([id, isFocused]) => {
  if (!id) loadRevision++;
  users.value = [];
  candidates.value = [];
  pending.value = null;
  loadError.value = "";
  error.value = "";
  loading.value = !!id;
  await load();
  if (org.value?.id === id && focused.value === isFocused) loading.value = false;
}, { immediate: true });

async function run(key: string, action: () => Promise<void>): Promise<void> {
  busy.value = key;
  try {
    await action();
    error.value = "";
  } catch (cause) {
    error.value = describeError(cause, errors.common.unknown);
  } finally {
    busy.value = "";
  }
}

const add = () =>
  run("add", async () => {
    if (!org.value || !picked.value) return;
    await api.setOrgUser(org.value.id, picked.value, { role: pickedRole.value });
    picked.value = "";
    await load();
  });

const addPerson = () =>
  run("person", async () => {
    const value = person.value.trim();
    if (!org.value || !value) return;
    await api.addOrgUser(org.value.id, {
      ...(value.includes("@") ? { email: value } : { subject: value }),
      role: personRole.value,
    });
    person.value = "";
    await load();
  });

const setRole = (user: User, role: unknown) =>
  run(user.identity_id + (user.workspace_id ?? ""), async () => {
    if (!org.value) return;
    await api.setOrgUser(org.value.id, user.identity_id, {
      role: String(role),
      workspace: user.workspace_id,
    });
    await load();
  });

const toggleStatus = (user: User) =>
  run(user.identity_id + "status", async () => {
    if (!org.value) return;
    await (user.status === "suspended" ? api.reactivateOrgUser : api.suspendOrgUser)(
      org.value.id,
      user.identity_id,
    );
    await load();
  });

const remove = (user: User) =>
  run(user.identity_id + (user.workspace_id ?? ""), async () => {
    if (!org.value) return;
    await api.removeOrgUser(org.value.id, user.identity_id, user.workspace_id);
    await load();
  });
</script>

<template>
  <div>
    <PageHeader title="Users" as="h2">
      <span v-if="org && org.id !== identities.org?.id" class="text-label text-fg-muted">{{ org.name }}</span>
      <Button v-if="selected" as-child variant="outline" size="sm"><RouterLink :to="{ name: 'org-members' }">All users</RouterLink></Button>
    </PageHeader>

    <ReadError v-if="loadError" :message="loadError" retry-label="Retry" class="mb-4" @retry="load" />
    <template v-else>
      <ActionError v-if="error" :message="error" class="mb-4" />
      <Skeleton v-if="loading" class="h-16 w-full" />
      <DataTable
        v-else
        :columns="columns"
        :rows="visibleUsers"
        :row-key="(user) => user.identity_id + (user.workspace_id ?? '')"
        storage-key="org-members"
      >
        <template #cell-user="{ row }">
          <span class="font-medium">
            <UserReference v-if="!focused" :id="row.identity_id" :name="row.display_name" :kind="row.kind" :org-id="org?.id" />
            <template v-else>{{ row.display_name || row.identity_id }}</template>
          </span>
        </template>
        <template #cell-kind="{ row }"><span class="text-fg-subtle">{{ KIND_LABELS[row.kind] ?? row.kind }}</span></template>
        <template #cell-workspace="{ row }"><span class="font-mono text-caption text-fg-subtle">{{ row.workspace_id ?? "–" }}</span></template>
        <template #cell-role="{ row }">
          <span v-if="focused">{{ ROLE_LABELS[row.role] }}</span>
          <Select v-else :model-value="row.role" @update:model-value="setRole(row, $event)">
            <SelectTrigger class="w-36" :aria-label="`Role for ${row.display_name}`">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="role in ROLES" :key="role" :value="role">{{ ROLE_LABELS[role] }}</SelectItem>
            </SelectContent>
          </Select>
        </template>
        <template #cell-status="{ row }"><Badge :variant="statusOf(row).tone">{{ statusOf(row).label }}</Badge></template>
        <template #cell-last-sign-in="{ row }">
          <span class="text-label text-fg-subtle"><Timestamp v-if="row.last_sign_in" :at="row.last_sign_in" /><template v-else>–</template></span>
        </template>
        <template v-if="!focused" #actions="{ row }">
          <MoreMenu :label="`${row.display_name} actions`">
            <DropdownMenuItem
              v-if="!row.workspace_id && row.kind !== 'system'"
              :disabled="busy !== ''"
              @select="toggleStatus(row)"
            >
              <Play v-if="row.status === 'suspended'" /><Pause v-else />{{ row.status === "suspended" ? "Reactivate" : "Suspend" }}
            </DropdownMenuItem>
            <DropdownMenuItem variant="destructive" :disabled="busy !== ''" @select="pending = row">
              <Trash2 />Remove
            </DropdownMenuItem>
          </MoreMenu>
        </template>
        <template #empty>
          <Empty class="py-6">
            <EmptyHeader>
              <EmptyTitle>{{ selected ? 'User not found in this organisation' : 'No users yet' }}</EmptyTitle>
            </EmptyHeader>
          </Empty>
        </template>
      </DataTable>
    </template>

    <template v-if="!focused && org">
      <Section v-if="candidates.length" title="Add an identity">
        <form class="flex flex-wrap items-center gap-2" @submit.prevent="add">
          <Select v-model="picked">
            <SelectTrigger class="w-64" aria-label="Identity">
              <SelectValue placeholder="Choose an identity" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="identity in candidates" :key="identity.id" :value="identity.id">
                {{ identity.display_name }}
              </SelectItem>
            </SelectContent>
          </Select>
          <Select v-model="pickedRole">
            <SelectTrigger class="w-36" aria-label="Role">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem v-for="role in ROLES" :key="role" :value="role">{{ ROLE_LABELS[role] }}</SelectItem>
            </SelectContent>
          </Select>
          <Button type="submit" size="sm" :disabled="!picked || busy !== ''">
            <Plus data-icon="inline-start" /> Add user</Button>
        </form>
      </Section>

      <!-- The two ways to add a person sit side by side under the table, so
           neither form strands its fields across the whole frame. -->
      <div class="grid items-start gap-6" :class="org.id === identities.homeOrg ? 'lg:grid-cols-2' : ''">
        <CreateAccount v-if="org.id === identities.homeOrg" class="mb-0" @created="load" />

        <Section title="Invite a person" class="mb-0">
          <form class="flex flex-wrap items-center gap-2" @submit.prevent="addPerson">
            <Input
              v-model="person"
              class="w-64"
              aria-label="Email or provider subject"
              placeholder="Email or provider subject"
            />
            <Select v-model="personRole">
              <SelectTrigger class="w-36" aria-label="Role for the new person">
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem v-for="role in ROLES" :key="role" :value="role">{{ ROLE_LABELS[role] }}</SelectItem>
              </SelectContent>
            </Select>
            <Button type="submit" size="sm" :disabled="!person.trim() || busy !== ''">
              <Plus data-icon="inline-start" /><span>Invite person</span></Button>
          </form>
        </Section>
      </div>
    </template>
  </div>
<AlertDialog :open="pending !== null" @update:open="(v: boolean) => { if (!v) pending = null; }">
  <AlertDialogContent>
    <AlertDialogHeader>
      <AlertDialogTitle>Remove user?</AlertDialogTitle>
      <AlertDialogDescription>Remove {{ pending?.display_name }} from this organisation? Their access stops immediately.</AlertDialogDescription>
    </AlertDialogHeader>
    <AlertDialogFooter>
      <AlertDialogCancel>Cancel</AlertDialogCancel>
      <Button @click="if (pending) { const m = pending; pending = null; remove(m); }">Remove user</Button>
    </AlertDialogFooter>
  </AlertDialogContent>
</AlertDialog>
</template>
