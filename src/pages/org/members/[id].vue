<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { RouterLink, useRoute } from "vue-router";

import PageHeader from "@/base/PageHeader.vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { MetadataList } from "@/components/ui/metadata-list";
import { ReadError } from "@/components/ui/read-error";
import { Section } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { Timestamp } from "@/components/ui/timestamp";
import { errors } from "@/copy/errors";
import { ApiError, api, describeError, type OrgMemberDetail } from "@/lib/api";
import { useDetailName } from "@/lib/detail-name";
import { KIND_LABELS, MEMBER_STATUS, ROLE_LABELS, type Role } from "@/org/org";
import { useOrgStore } from "@/stores/org";

definePage({
  name: "org-member",
  meta: {
    label: "Member",
    nav: false,
    navPath: "/org/members",
    section: "org_members",
  },
});

/** One person's membership, read from the member detail endpoint: what the
 * members list cannot show. The reference that sent the operator here names
 * its org; otherwise the current org, the way the list reads it. */
const route = useRoute("org-member");
const identity = computed(() => String(route.params.id));
const identities = useOrgStore();
const org = computed(() => {
  const query = route.query.org;
  return typeof query === "string"
    ? identities.orgs.find((entry) => entry.id === query) ?? identities.org
    : identities.org;
});
const orgId = computed(() => org.value?.id ?? "");

type WorkspaceRow = NonNullable<OrgMemberDetail["workspaces"]>[number];

const member = ref<OrgMemberDetail | null>(null);
const error = ref("");
const notFound = ref(false);
const loading = ref(true);
let revision = 0;

async function load(): Promise<void> {
  const id = orgId.value;
  if (!id) {
    loading.value = false;
    return;
  }
  const mine = ++revision;
  loading.value = true;
  notFound.value = false;
  try {
    const reply = await api.orgMemberDetail(id, identity.value);
    if (mine !== revision) return;
    member.value = reply;
    error.value = "";
  } catch (cause) {
    if (mine !== revision) return;
    member.value = null;
    if (cause instanceof ApiError && cause.status === 404) {
      notFound.value = true;
      error.value = "";
    } else {
      error.value = describeError(cause, errors.common.unknown);
    }
  } finally {
    if (mine === revision) loading.value = false;
  }
}

watch([orgId, identity], () => void load(), { immediate: true });

useDetailName(() => member.value?.display_name);

const statusOf = (status: string) => MEMBER_STATUS[status] ?? { label: status || "–", tone: "idle" as const };
const roleLabel = (role: string | undefined) => (role ? ROLE_LABELS[role as Role] ?? role : "–");

const rows = computed(() => {
  const m = member.value;
  if (!m) return [];
  return [
    { label: "Kind", value: KIND_LABELS[m.kind] ?? m.kind },
    { label: "Role", value: roleLabel(m.role) },
    { label: "Status", value: statusOf(m.status).label },
    { label: "Security admin", value: m.security_admin ? "Yes" : "No" },
    { label: "Joined", value: m.joined_at },
    { label: "Last sign-in", value: m.last_sign_in ?? "" },
  ];
});

const workspaceColumns: DataTableColumn<WorkspaceRow>[] = [
  { id: "workspace", label: "Workspace", fixed: true, width: "auto" },
  { id: "role", label: "Role", width: "10rem" },
  { id: "joined", label: "Joined", width: "9rem", hide: "sm" },
];
</script>

<template>
  <div>
    <PageHeader :title="member?.display_name ?? identity" as="h2">
      <Button as-child variant="outline" size="sm"><RouterLink :to="{ name: 'org-members' }">All members</RouterLink></Button>
    </PageHeader>

    <ReadError v-if="error" :message="error" retry-label="Retry" class="mb-4" @retry="load" />
    <Skeleton v-if="loading" class="h-16 w-full" />
    <Empty v-else-if="notFound" class="py-6">
      <EmptyHeader><EmptyTitle>No such member in this organisation</EmptyTitle></EmptyHeader>
    </Empty>
    <template v-else-if="member">
      <Section title="Membership">
        <MetadataList :rows="rows">
          <template #value="{ row }">
            <Badge v-if="row.label === 'Status'" :variant="statusOf(member.status).tone">{{ row.value }}</Badge>
            <Timestamp v-else-if="row.label === 'Joined'" :at="member.joined_at" />
            <Timestamp v-else-if="row.label === 'Last sign-in' && member.last_sign_in" :at="member.last_sign_in" />
            <span v-else-if="row.label === 'Last sign-in'">–</span>
            <span v-else>{{ row.value }}</span>
          </template>
        </MetadataList>
      </Section>

      <Section v-if="member.workspaces?.length" title="Workspaces">
        <DataTable
          :columns="workspaceColumns"
          :rows="member.workspaces"
          :row-key="(row) => row.workspace_id"
          storage-key="org-member-workspaces"
        >
          <template #cell-workspace="{ row }">
            <span class="font-medium">{{ row.workspace_name ?? row.workspace_id }}</span>
          </template>
          <template #cell-role="{ row }"><span>{{ roleLabel(row.role) }}</span></template>
          <template #cell-joined="{ row }"><Timestamp :at="row.joined_at" /></template>
        </DataTable>
      </Section>
    </template>
  </div>
</template>
