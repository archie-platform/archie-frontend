<script setup lang="ts">
import ActionError from "@/components/ui/action-error/ActionError.vue";
import { ref } from "vue";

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
import { api, describeError, type ActionType } from "@/lib/api";
import { useFilteredList } from "@/lib/sys-query";
import { stateLabel } from "@/runs/state";

definePage({
  name: "controls-action-types",
  meta: {
    label: "Action types",
    description: "Approval level for each action type.",
    navPath: "/controls/action-types",
    section: "controls",
  },
});

const { data, error, reload, query, clear } = useFilteredList((sysQuery) => api.actionTypes(sysQuery));

const actionTypePath = (c: ActionType) => `/controls/action-types/${encodeURIComponent(c.id)}`;

const actionTypeColumns: DataTableColumn<ActionType>[] = [
  { id: "action", label: "Action", fixed: true, width: "auto", sort: (c) => `${c.connector}.${c.action}` },
  { id: "target", label: "Target", hide: "md", width: "14rem", sort: (c) => c.target_kind ?? "" },
  { id: "level", label: "Level", fixed: true, width: "13rem", sort: (c) => c.level },
  { id: "count", label: "Approved in a row", hide: "md", width: "11rem", sort: (c) => c.count },
  { id: "decisions", label: "Decisions", hidden: true, hide: "md", width: "7rem", sort: (c) => c.decisions },
  { id: "last", label: "Last decided", hide: "sm", width: "9rem", sort: (c) => (c.last_decided_at ? Date.parse(c.last_decided_at) : 0) },
];

const resetError = ref("");
async function reset(c: ActionType): Promise<void> {
  resetError.value = "";
  try {
    await api.resetActionType(c.id);
  } catch (cause) {
    resetError.value = describeError(cause, errors.common.unknown);
  }
  await reload();
}
</script>

<template>
  <div>
    <PageHeader title="Action types">
      <ListFilter label="Filter action types" fields="connector, action, target_kind, environment, level, default, decisions, count" example="connector=mistral" />
    </PageHeader>
    <ActionError v-if="resetError" :message="resetError" class="mb-2 text-caption text-danger" />
    <ReadError v-if="error" :message="error" retry-label="Retry" @retry="reload" />
    <Skeleton v-else-if="!data" class="h-16 w-full" />
    <DataTable
      v-else
      :columns="actionTypeColumns"
      :rows="data"
      :row-key="(c) => c.id"
      :row-link="actionTypePath"
      :row-label="(c) => `${c.connector}.${c.action}`"
      storage-key="action-types"
    >
      <template #cell-action="{ row }">
        <span class="font-mono text-caption">{{ row.connector }}.{{ row.action }}</span>
      </template>
      <template #cell-target="{ row }">
        <span v-if="row.target_kind || row.environment" class="inline-flex items-baseline gap-1">
          <span>{{ row.target_kind }}</span>
          <span v-if="row.environment" class="text-caption text-fg-muted">· {{ row.environment }}</span>
        </span>
        <span v-else class="text-fg-subtle">—</span>
      </template>
      <template #cell-level="{ row }">
        <Badge variant="outline" :title="row.tightened_because || undefined">{{ stateLabel(row.level) }}</Badge>
        <span v-if="row.level !== row.default" class="text-caption text-fg-muted"> from {{ stateLabel(row.default) }}</span>
      </template>
      <template #cell-count="{ row }">{{ row.threshold ? `${row.count} / ${row.threshold}` : row.count }}</template>
      <template #cell-decisions="{ row }">{{ row.decisions }}</template>
      <template #cell-last="{ row }"><Timestamp :at="row.last_decided_at" /></template>
      <template #actions="{ row }">
        <div @click.stop>
          <MoreMenu :label="`${row.connector}.${row.action} actions`">
            <DropdownMenuItem :disabled="row.level === row.default" @select="reset(row)">Reset to {{ stateLabel(row.default) }}</DropdownMenuItem>
          </MoreMenu>
        </div>
      </template>
      <template #empty>
        <Empty>
          <EmptyHeader><EmptyTitle>{{ query ? "No action type matches the filter" : "No action types" }}</EmptyTitle></EmptyHeader>
          <EmptyContent v-if="query"><Button variant="outline" size="sm" @click="clear">Clear filter</Button></EmptyContent>
        </Empty>
      </template>
    </DataTable>
  </div>
</template>
