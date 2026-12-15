<script setup lang="ts">
import ActionError from "@/components/ui/action-error/ActionError.vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { MetadataList } from "@/components/ui/metadata-list";
import { Spinner } from "@/components/ui/spinner";
import { Timestamp } from "@/components/ui/timestamp";
import type { WorkflowStats } from "@/lib/api";
import { stateLabel, stateTone } from "@/runs/state";
import type { WorkflowRun } from "./workflow-runs";
import { computed } from "vue";

/** How one workflow's runs went: what they add up to, then the recent runs.
 * The run list is the one the canvas picks from, so the two never disagree. */
const props = defineProps<{ runs: WorkflowRun[]; loading: boolean; error: string; stats?: WorkflowStats }>();
const emit = defineEmits<{ retry: [] }>();

const columns: DataTableColumn<WorkflowRun>[] = [
  { id: "status", label: "Status", fixed: true, width: "11rem", sort: (run) => run.status },
  { id: "source", label: "Source", hide: "sm", width: "6rem" },
  { id: "version", label: "Version", hide: "sm", width: "6rem", sort: (run) => run.version },
  { id: "created", label: "Started", sort: (run) => run.created_at },
  { id: "error", label: "Error", hide: "md", width: "24rem" },
];

const totals = computed(() => {
  const s = props.stats;
  if (!s) return [];
  return [
    { label: "Runs", value: String(s.total) },
    ...(s.success_rate === undefined ? [] : [{ label: "Success rate", value: `${Math.round(s.success_rate * 100)}%` }]),
    ...(s.failed ? [{ label: "Failed", value: String(s.failed) }] : []),
    ...(s.active ? [{ label: "Running", value: String(s.active) }] : []),
  ];
});
</script>

<template>
  <div class="space-y-4">
    <MetadataList v-if="totals.length" :rows="totals" />
    <p v-if="loading && !runs.length" class="flex items-center gap-2 text-label text-fg-muted"><Spinner />Loading runs…</p>
    <div v-else-if="error && !runs.length" role="alert" class="flex items-center gap-2 text-label text-danger">
      {{ error }}
      <Button variant="outline" size="sm" @click="emit('retry')">Retry</Button>
    </div>
    <Empty v-else-if="!runs.length"><EmptyHeader><EmptyTitle>No runs yet</EmptyTitle></EmptyHeader></Empty>
    <template v-else>
      <ActionError v-if="error" :message="error" class="mb-2 text-label text-danger" />
      <DataTable
        :columns="columns"
        :rows="runs"
        :row-key="(run) => run.id"
        :row-link="(run) => `/runs/${run.id}`"
        :row-label="(run) => `Run ${run.id.slice(0, 8)}`"
        :initial-sort="{ id: 'created', desc: true }"
        storage-key="workflow-runs"
      >
        <template #cell-status="{ row }"><Badge :variant="stateTone(row.status)">{{ stateLabel(row.status) }}</Badge></template>
        <template #cell-source="{ row }"><span class="text-caption text-fg-muted">{{ row.source === "test" ? "Test" : "" }}</span></template>
        <template #cell-version="{ row }"><span class="font-mono text-caption text-fg-subtle">{{ row.source === "test" ? "" : `v${row.version}` }}</span></template>
        <template #cell-created="{ row }"><Timestamp :at="row.created_at" /></template>
        <template #cell-error="{ row }"><span class="text-caption text-danger" :title="row.error">{{ row.error }}</span></template>
      </DataTable>
    </template>
  </div>
</template>
