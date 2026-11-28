<script setup lang="ts">
import { RouterLink } from "vue-router";

import ListFilter from "@/base/ListFilter.vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { ReadError } from "@/components/ui/read-error";
import { Skeleton } from "@/components/ui/skeleton";
import { Timestamp } from "@/components/ui/timestamp";
import { api, type Guard } from "@/lib/api";
import { useFilteredList } from "@/lib/sys-query";

definePage({
  name: "controls-guards",
  meta: {
    label: "Guards",
    description: "Guards that inspect actions before they run.",
    navPath: "/controls/guards",
    section: "controls",
  },
});

const { data, error, reload, query, clear } = useFilteredList((sysQuery) => api.guards(sysQuery));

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
    <div class="mb-3 flex justify-end">
      <ListFilter label="Filter guards" fields="name, package, scope, version, advisory, enabled, state" example="state=running" />
    </div>
    <ReadError v-if="error" :message="error" retry-label="Retry" @retry="reload" />
    <Skeleton v-else-if="!data" class="h-16 w-full" />
    <DataTable
      v-else
      :columns="guardColumns"
      :rows="data"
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
          <Badge v-if="row.scope" variant="outline" class="ml-1.5">{{ row.scope }}</Badge>
        </template>
      </template>
      <template #cell-mode="{ row }">
        <Badge :variant="row.advisory ? 'idle' : 'ok'" :title="row.latest?.advisory_reason || undefined">{{ row.advisory ? "Advisory" : "Enforcing" }}</Badge>
      </template>
      <template #cell-status="{ row }">
        <Badge v-if="row.built_in || row.state === 'running'" variant="ok">Running</Badge>
        <Badge v-else-if="row.state === 'failed' || row.error" variant="danger" :title="row.error || undefined">Failed</Badge>
        <Badge v-else variant="idle">{{ row.enabled === false ? "Disabled" : row.state || "Stopped" }}</Badge>
      </template>
      <template #cell-latest="{ row }">
        <span v-if="row.latest" class="text-caption">
          <Timestamp :at="row.latest.at" /><template v-if="row.latest.model"> · {{ row.latest.model }}</template><template v-if="row.latest.answer"> · {{ row.latest.answer }}</template>
          <Badge v-if="row.latest.trusted === false" variant="warn" class="ml-1">Not trusted</Badge>
        </span>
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
    <div class="mt-3 flex flex-wrap gap-4 text-caption text-fg-muted">
      <RouterLink class="underline" :to="{ path: '/settings/extensions', query: { tab: 'packages', kind: 'guards' } }">Manage guards</RouterLink>
      <RouterLink class="underline" :to="{ path: '/settings/extensions', query: { tab: 'marketplace', kind: 'guards' } }">Browse guard extensions</RouterLink>
    </div>
  </div>
</template>
