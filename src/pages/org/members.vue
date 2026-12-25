<script setup lang="ts">
definePage({
  name: "org-members",
  meta: {
    section: "org_members",
    label: "Members",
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
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { MoreMenu } from "@/components/ui/more-menu";
import { api, describeError } from "@/lib/api";
import { errors } from "@/copy/errors";
import { useOrgStore } from "@/stores/org";
import { KIND_LABELS, MEMBER_STATUS, ROLE_LABELS, ROLES, type Candidate, type Member, type Role } from "@/org/org";
import UserReference from "@/org/UserReference.vue";

/**
 * The org's members and the role each holds. A membership is org-wide, or
 * scoped to one workspace when the row names one; changing a role or removing
 * a member touches exactly that membership.
 */
const members = ref<Member[]>([]);
const candidates = ref<Candidate[]>([]);
const error = ref("");
const loadError = ref("");
const loading = ref(true);
const busy = ref("");
const identities = useOrgStore();
const route = useRoute();
const selected = computed(() => typeof route.query.member === "string" ? route.query.member : "");
const focused = computed(() => !!selected.value);
const org = computed(() => selected.value && typeof route.query.org === "string"
  ? identities.orgs.find((entry) => entry.id === route.query.org)
  : identities.org);
const visibleMembers = computed(() => selected.value
  ? members.value.filter((member) => member.identity_id === selected.value && member.kind === "user")
  : members.value);

const picked = ref("");
const pickedRole = ref<Role>("viewer");
// A person who has not signed in yet, named by email or by the provider's
// subject. Adding an address reserves it: a local account made with that
// address takes over the identity, or the provider's first assertion of it.
const person = ref("");
const personRole = ref<Role>("viewer");
const pending = ref<Member | null>(null);
const statusOf = (member: Member) =>
  MEMBER_STATUS[member.status] ?? { label: member.status || "–", tone: "idle" as const };

let loadRevision = 0;
async function load(): Promise<void> {
  if (!org.value) return;
  const id = org.value.id;
  const revision = ++loadRevision;
  try {
    const [list, offered] = await Promise.all([
      identities.readMembers(id, true),
      focused.value ? null : api.orgMemberCandidates<{ identities: Candidate[] }>(id),
    ]);
    if (revision !== loadRevision) return;
    members.value = list;
    candidates.value = offered?.identities ?? [];
    loadError.value = "";
  } catch (cause) {
    if (revision === loadRevision) loadError.value = describeError(cause, errors.common.unknown);
  }
}

watch([() => org.value?.id, focused], async ([id, isFocused]) => {
  if (!id) loadRevision++;
  members.value = [];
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
    await api.setOrgMember(org.value.id, picked.value, { role: pickedRole.value });
    picked.value = "";
    await load();
  });

const addPerson = () =>
  run("person", async () => {
    const value = person.value.trim();
    if (!org.value || !value) return;
    await api.addOrgMember(org.value.id, {
      ...(value.includes("@") ? { email: value } : { subject: value }),
      role: personRole.value,
    });
    person.value = "";
    await load();
  });

const setRole = (member: Member, role: unknown) =>
  run(member.identity_id + (member.workspace_id ?? ""), async () => {
    if (!org.value) return;
    await api.setOrgMember(org.value.id, member.identity_id, {
      role: String(role),
      workspace: member.workspace_id,
    });
    await load();
  });

const toggleStatus = (member: Member) =>
  run(member.identity_id + "status", async () => {
    if (!org.value) return;
    await (member.status === "suspended" ? api.reactivateOrgMember : api.suspendOrgMember)(
      org.value.id,
      member.identity_id,
    );
    await load();
  });

const remove = (member: Member) =>
  run(member.identity_id + (member.workspace_id ?? ""), async () => {
    if (!org.value) return;
    await api.removeOrgMember(org.value.id, member.identity_id, member.workspace_id);
    await load();
  });
</script>

<template>
  <div>
    <PageHeader title="Members" as="h2">
      <span v-if="org && org.id !== identities.org?.id" class="text-label text-fg-muted">{{ org.name }}</span>
      <Button v-if="selected" as-child variant="outline" size="sm"><RouterLink :to="{ name: 'org-members' }">All members</RouterLink></Button>
    </PageHeader>

    <ReadError v-if="loadError" :message="loadError" retry-label="Retry" class="mb-4" @retry="load" />
    <ActionError v-if="error" :message="error" class="mb-4" />

    <Section>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead class="w-full">Member</TableHead>
              <TableHead class="w-28">Kind</TableHead>
              <TableHead class="w-44">Workspace</TableHead>
              <TableHead class="w-44">Role</TableHead>
              <TableHead class="w-28">Status</TableHead>
              <TableHead class="w-40">Last sign-in</TableHead>
              <TableHead v-if="!focused" class="w-28 text-right">Actions</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            <TableRow v-for="member in visibleMembers" :key="member.identity_id + (member.workspace_id ?? '')">
              <TableCell class="font-medium">
                <UserReference v-if="!focused" :id="member.identity_id" :name="member.display_name" :kind="member.kind" :org-id="org?.id" />
                <template v-else>{{ member.display_name || member.identity_id }}</template>
              </TableCell>
              <TableCell class="text-fg-subtle">{{ KIND_LABELS[member.kind] ?? member.kind }}</TableCell>
              <TableCell class="font-mono text-caption text-fg-subtle">{{ member.workspace_id ?? "–" }}</TableCell>
              <TableCell>
                <span v-if="focused">{{ ROLE_LABELS[member.role] }}</span>
                <Select v-else :model-value="member.role" @update:model-value="setRole(member, $event)">
                  <SelectTrigger class="w-36" :aria-label="`Role for ${member.display_name}`">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem v-for="role in ROLES" :key="role" :value="role">{{ ROLE_LABELS[role] }}</SelectItem>
                  </SelectContent>
                </Select>
              </TableCell>
              <TableCell><Badge :variant="statusOf(member).tone">{{ statusOf(member).label }}</Badge></TableCell>
              <TableCell class="text-label text-fg-subtle"><Timestamp v-if="member.last_sign_in" :at="member.last_sign_in" /><template v-else>–</template></TableCell>
              <TableCell v-if="!focused" class="text-right">
                <MoreMenu :label="`${member.display_name} actions`">
                  <DropdownMenuItem
                    v-if="!member.workspace_id && member.kind !== 'system'"
                    :disabled="busy !== ''"
                    @select="toggleStatus(member)"
                  >
                    <Play v-if="member.status === 'suspended'" /><Pause v-else />{{ member.status === "suspended" ? "Reactivate" : "Suspend" }}
                  </DropdownMenuItem>
                  <DropdownMenuItem variant="destructive" :disabled="busy !== ''" @select="pending = member">
                    <Trash2 />Remove
                  </DropdownMenuItem>
                </MoreMenu>
              </TableCell>
            </TableRow>
            <TableRow v-if="loading">
              <TableCell :colspan="focused ? 6 : 7" class="text-label text-fg-muted" role="status">Loading members…</TableCell>
            </TableRow>
            <TableRow v-else-if="!visibleMembers.length && !error">
              <TableCell :colspan="focused ? 6 : 7">
                <Empty class="py-6">
                  <EmptyHeader>
                    <EmptyTitle>{{ selected ? 'Member not found in this organisation' : 'No members yet' }}</EmptyTitle>
                  </EmptyHeader>
                </Empty>
              </TableCell>
            </TableRow>
          </TableBody>
        </Table>
    </Section>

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
            <Plus data-icon="inline-start" /> Add member</Button>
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
      <AlertDialogTitle>Remove member?</AlertDialogTitle>
      <AlertDialogDescription>Remove {{ pending?.display_name }} from this organisation? Their access stops immediately.</AlertDialogDescription>
    </AlertDialogHeader>
    <AlertDialogFooter>
      <AlertDialogCancel>Cancel</AlertDialogCancel>
      <Button @click="if (pending) { const m = pending; pending = null; remove(m); }">Remove member</Button>
    </AlertDialogFooter>
  </AlertDialogContent>
</AlertDialog>
</template>
