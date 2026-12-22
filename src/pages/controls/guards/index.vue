<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";

import ActionError from "@/components/ui/action-error/ActionError.vue";
import ListFilter from "@/base/ListFilter.vue";
import PageHeader from "@/base/PageHeader.vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { MoreMenu } from "@/components/ui/more-menu";
import { ReadError } from "@/components/ui/read-error";
import { Skeleton } from "@/components/ui/skeleton";
import { Timestamp } from "@/components/ui/timestamp";
import { errors } from "@/copy/errors";
import { api, describeError, type Extension, type Guard } from "@/lib/api";
import { scopeLabel } from "@/lib/scope";
import { statusKindOf } from "@/lib/status";
import { useFilteredList } from "@/lib/sys-query";
import { useRead } from "@/lib/use-read";

definePage({
  name: "controls-guards",
  meta: {
    label: "Guards",
    description: "Guards, their trust status and latest verdicts.",
    navPath: "/controls/guards",
    section: "controls",
  },
});

const { data, error, reload, query, clear } = useFilteredList((sysQuery) => api.guards(sysQuery));

const guards = computed(() => data.value?.items ?? []);
const fields = computed(() => (data.value?.fields ?? []).join(", "));
/** The status values the server reports, so the badge shows its label in its
 * tone instead of the page making both up. */
const statuses = computed(() => new Map((data.value?.statuses ?? []).map((s) => [s.value, s])));
const statusOf = (g: Guard) => statuses.value.get(g.status) ?? { value: g.status, label: g.status, tone: "idle" };
const statusKind = (g: Guard) => statusKindOf(statusOf(g).tone);

const guardKey = (g: Guard) => g.installation_id || g.name;
const guardPath = (g: Guard) => `/controls/guards/${encodeURIComponent(guardKey(g))}`;

// The guard controls carry no override capabilities; the caller's own
// installations do, so rows get them by installation id.
const records = useRead(() => api.extensions("guards"));
onMounted(() => void records.reload());
const recordOf = (g: Guard): Extension | undefined =>
  (records.data.value ?? []).find((record) => record.id === g.installation_id);
const canOverride = (g: Guard) => {
  const record = recordOf(g);
  return !!record && !record.editable && ((record.overridden_by?.length ?? 0) > 0 || (record.can_override?.length ?? 0) > 0);
};
const overrideError = ref("");
const overriding = ref(false);
async function override(g: Guard, scope: "org" | "person", off: boolean): Promise<void> {
  const record = recordOf(g);
  if (!record || overriding.value) return;
  overriding.value = true;
  overrideError.value = "";
  try {
    await api.putInstallationOverride(record.id, scope, off);
    await Promise.all([reload(), records.reload()]);
  } catch (cause) {
    overrideError.value = describeError(cause, errors.common.unknown);
  } finally {
    overriding.value = false;
  }
}

const guardColumns: DataTableColumn<Guard>[] = [
  { id: "name", label: "Guard", fixed: true, width: "20rem", sort: (j) => j.name },
  { id: "mode", label: "Mode", fixed: true, width: "8rem" },
  { id: "status", label: "Status", hide: "sm", width: "8rem" },
  { id: "latest", label: "Last evaluation", hide: "md", width: "auto" },
];
</script>

<template>
  <div>
    <PageHeader title="Guards">
      <Button as-child variant="outline" size="sm"><RouterLink :to="{ path: '/settings/extensions/packages', query: { kind: 'guards' } }">Packages</RouterLink></Button>
      <Button as-child variant="outline" size="sm"><RouterLink :to="{ path: '/settings/extensions/marketplace', query: { kind: 'guards' } }">Marketplace</RouterLink></Button>
      <ListFilter label="Filter guards" :fields="fields" example="state=running" />
    </PageHeader>
    <ActionError v-if="overrideError" :message="overrideError" class="mb-4" />
    <ReadError v-if="error" :message="error" retry-label="Retry" @retry="reload" />
    <Skeleton v-else-if="!data" class="h-16 w-full" />
    <DataTable
      v-else
      :columns="guardColumns"
      :rows="guards"
      :row-key="guardKey"
      :row-link="guardPath"
      :row-label="(j) => j.name"
      storage-key="guards"
    >
      <template #cell-name="{ row }">
        <span class="block min-w-0">
          <span class="font-medium">{{ row.name }}</span>
          <Badge v-if="row.built_in" variant="outline" class="ml-1.5">Built-in</Badge>
          <template v-else>
            <span v-if="row.version" class="ml-1 text-caption text-fg-subtle">{{ row.version }}</span>
            <Badge v-if="row.scope" variant="outline" class="ml-1.5">{{ scopeLabel(row.scope) }}</Badge>
            <Badge v-if="recordOf(row)?.overridden" variant="idle" class="ml-1.5">Switched off</Badge>
          </template>
          <span v-if="row.description" class="block truncate text-caption text-fg-muted">{{ row.description }}</span>
        </span>
      </template>
      <template #cell-mode="{ row }">
        <Badge :variant="row.advisory ? 'idle' : 'info'" :title="row.latest?.advisory_reason || undefined">{{ row.advisory ? "Advisory" : "Enforcing" }}</Badge>
      </template>
      <template #cell-status="{ row }">
        <Badge :variant="statusKind(row)" :title="row.error || undefined">{{ statusOf(row).label }}</Badge>
      </template>
      <template #cell-latest="{ row }">
        <span v-if="row.latest" class="text-caption">
          <Timestamp :at="row.latest.at" /><template v-if="row.latest.model"> · {{ row.latest.model }}</template><template v-if="row.latest.answer"> · {{ row.latest.answer }}</template>
          <Badge v-if="row.latest.trusted === false" variant="warn" class="ml-1">Not trusted</Badge>
        </span>
        <span v-else class="text-caption text-fg-subtle">–</span>
      </template>
      <template #actions="{ row }">
        <Button
          v-if="!row.built_in && row.installation_id"
          as-child
          variant="ghost"
          size="sm"
          @click.stop
        ><RouterLink :to="{ path: '/settings/extensions', query: { tab: 'installations', configure: row.installation_id } }">Configure</RouterLink></Button>
        <MoreMenu v-if="canOverride(row)" :label="`${row.name} use`">
          <template v-for="scope in recordOf(row)?.overridden_by ?? []" :key="`restore-${scope}`">
            <DropdownMenuItem :disabled="overriding" @select="override(row, scope, false)">Use again {{ scope === 'org' ? 'for the organisation' : 'for me' }}</DropdownMenuItem>
          </template>
          <template v-for="scope in recordOf(row)?.can_override ?? []" :key="`off-${scope}`">
            <DropdownMenuItem v-if="!(recordOf(row)?.overridden_by?.length)" :disabled="overriding" @select="override(row, scope, true)">Switch off {{ scope === 'org' ? 'for the organisation' : 'for me' }}</DropdownMenuItem>
          </template>
        </MoreMenu>
      </template>
      <template #empty>
        <Empty>
          <EmptyHeader><EmptyTitle>{{ query ? "No guard matches the filter" : "No guards" }}</EmptyTitle></EmptyHeader>
          <EmptyContent v-if="query"><Button variant="outline" size="sm" @click="clear">Clear filter</Button></EmptyContent>
        </Empty>
      </template>
    </DataTable>
  </div>
</template>
