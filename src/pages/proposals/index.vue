<script setup lang="ts">
definePage({
  name: "proposals",
  meta: {
    label: "Proposals",
    description: "Changes Archie proposes, with their evidence and the actions they take.",
    section: "proposals",
  },
});

import { ref, watch } from "vue";

import ListFilter from "@/base/ListFilter.vue";
import PageHeader from "@/base/PageHeader.vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { ReadError } from "@/components/ui/read-error";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Timestamp } from "@/components/ui/timestamp";
import { api, type Proposal, type ProposalState } from "@/lib/api";
import { useFilteredList } from "@/lib/sys-query";
import { usePoll } from "@/lib/use-read";
import { useLiveResource } from "@/stores/session";
import { kindLabel, proposalStateLabel, proposalTone, STATES } from "@/proposals/state";

// The tab picks the state in SQL; the filter narrows what comes back.
const state = ref<ProposalState>("pending");
const { data, error, loading, reload, query, clear } = useFilteredList((sysQuery) => api.proposals(state.value, sysQuery));
watch(state, () => {
  data.value = undefined;
  error.value = "";
  void reload();
});
// A background refresh must not supersede a slow read for the same tab.
function refresh(): void {
  if (!loading.value) void reload();
}
useLiveResource(null, refresh);
usePoll(refresh);

const columns: DataTableColumn<Proposal>[] = [
  { id: "title", label: "Proposal", fixed: true, width: "auto", sort: (p) => p.title },
  { id: "kind", label: "Kind", hide: "sm", width: "10rem", sort: (p) => p.kind },
  { id: "state", label: "State", fixed: true, width: "8rem", sort: (p) => p.state },
  { id: "needs", label: "Needs", hide: "md", width: "11rem" },
  { id: "created", label: "Proposed", hide: "sm", width: "8rem", sort: (p) => Date.parse(p.created_at) },
];
</script>

<template>
  <div>
    <PageHeader title="Proposals">
      <Tabs v-model="state">
        <TabsList>
          <TabsTrigger v-for="s in STATES" :key="s.value" :value="s.value">{{ s.label }}</TabsTrigger>
        </TabsList>
      </Tabs>
      <ListFilter label="Filter proposals" fields="id, kind, state, needs, title, target_kind, target_id" example="titleLIKEdeploy" />
    </PageHeader>
    <ReadError v-if="error" :class="data && 'mb-2'" :message="error" retry-label="Retry" @retry="reload" />
    <div v-if="!data && !error" role="status" aria-label="Loading proposals" class="space-y-2"><Skeleton class="h-10 w-full" /><Skeleton class="h-10 w-full" /></div>
    <Empty v-else-if="data && !data.length">
      <EmptyHeader><EmptyTitle>{{ query ? "No proposal matches the filter" : "No proposals" }}</EmptyTitle></EmptyHeader>
      <EmptyContent v-if="query"><Button size="sm" variant="outline" @click="clear">Clear filter</Button></EmptyContent>
    </Empty>
    <DataTable
      v-else-if="data"
      :columns="columns"
      :rows="data"
      :row-key="(p) => p.id"
      :row-link="(p) => `/proposals/${p.id}`"
      :row-label="(p) => p.title"
      storage-key="proposals"
      :initial-sort="{ id: 'created', desc: true }"
    >
      <template #cell-title="{ row }">
        <span class="font-medium">{{ row.title }}</span>
        <span v-if="row.actions.length" class="ml-2 text-caption text-fg-subtle">{{ row.actions.length }} {{ row.actions.length === 1 ? "action" : "actions" }}</span>
      </template>
      <template #cell-kind="{ row }">{{ kindLabel(row.kind) }}</template>
      <template #cell-state="{ row }"><Badge :variant="proposalTone(row.state)">{{ proposalStateLabel(row.state) }}</Badge></template>
      <template #cell-needs="{ row }"><span class="text-caption text-fg-muted">{{ row.needs === "authority" ? "A person with authority" : "The owner" }}</span></template>
      <template #cell-created="{ row }"><Timestamp :at="row.created_at" /></template>
    </DataTable>
  </div>
</template>
