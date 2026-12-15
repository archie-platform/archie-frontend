<script setup lang="ts">
import { computed } from "vue";
import { RouterLink } from "vue-router";

import ListFilter from "@/base/ListFilter.vue";
import PageHeader from "@/base/PageHeader.vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { ReadError } from "@/components/ui/read-error";
import { Skeleton } from "@/components/ui/skeleton";
import { Timestamp } from "@/components/ui/timestamp";
import { api, type Guard } from "@/lib/api";
import { scopeLabel } from "@/lib/scope";
import { statusKindOf } from "@/lib/status";
import { useFilteredList } from "@/lib/sys-query";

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

const guardColumns: DataTableColumn<Guard>[] = [
  { id: "name", label: "Guard", fixed: true, width: "auto", sort: (j) => j.name },
  { id: "mode", label: "Mode", fixed: true, width: "8rem" },
  { id: "status", label: "Status", hide: "sm", width: "8rem" },
  { id: "latest", label: "Last evaluation", hide: "md", width: "24rem" },
];
</script>

<template>
  <div>
    <PageHeader title="Guards">
      <Button as-child variant="ghost" size="sm"><RouterLink :to="{ path: '/settings/extensions', query: { tab: 'packages', kind: 'guards' } }">Manage</RouterLink></Button>
      <Button as-child variant="outline" size="sm"><RouterLink :to="{ path: '/settings/extensions', query: { tab: 'marketplace', kind: 'guards' } }">Browse</RouterLink></Button>
      <ListFilter label="Filter guards" :fields="fields" example="state=running" />
    </PageHeader>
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
        <span class="font-medium">{{ row.name }}</span>
        <Badge v-if="row.built_in" variant="outline" class="ml-1.5">Built-in</Badge>
        <template v-else>
          <span v-if="row.version" class="ml-1 text-caption text-fg-subtle">{{ row.version }}</span>
          <Badge v-if="row.scope" variant="outline" class="ml-1.5">{{ scopeLabel(row.scope) }}</Badge>
        </template>
      </template>
      <template #cell-mode="{ row }">
        <Badge :variant="row.advisory ? 'idle' : 'ok'" :title="row.latest?.advisory_reason || undefined">{{ row.advisory ? "Advisory" : "Enforcing" }}</Badge>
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
