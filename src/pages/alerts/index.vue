<script setup lang="ts">
import ActionError from "@/components/ui/action-error/ActionError.vue";
definePage({
  name: "alerts",
  meta: {
    label: "Alerts",
    description: "Operational alerts by lifecycle state, with the run working each one.",
    section: "alerts",
  },
});

import { computed, onMounted, ref, watch } from "vue";
import { RouterLink } from "vue-router";

import PageHeader from "@/base/PageHeader.vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { MoreMenu } from "@/components/ui/more-menu";
import { ReadError } from "@/components/ui/read-error";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Timestamp } from "@/components/ui/timestamp";
import { errors } from "@/copy/errors";
import { api, describeError, type Alert } from "@/lib/api";
import { usePoll, useRead } from "@/lib/use-read";
import { useLiveResource } from "@/stores/session";
import {
  ALERT_SEVERITIES,
  ALERT_STATES,
  alertSeverityLabel,
  alertSeverityTone,
  alertStateLabel,
  alertStateTone,
  canAcknowledge,
  canReopen,
  canSuppress,
  suppressUntilInput,
  suppressUntilIso,
} from "@/alerts/alerts";

const ALL = "__all__";
const filters = ref({ state: ALL, severity: ALL, source: ALL, targetKind: "", target: "" });

const { data, error, loading, reload } = useRead(() =>
  api.alerts({
    state: filters.value.state === ALL ? undefined : filters.value.state,
    severity: filters.value.severity === ALL ? undefined : filters.value.severity,
    source: filters.value.source === ALL ? undefined : filters.value.source,
    target_kind: filters.value.targetKind.trim() || undefined,
    target: filters.value.target.trim() || undefined,
  }),
);
const sources = useRead(() => api.eventSources());
onMounted(() => {
  void reload();
  void sources.reload();
});
useLiveResource("work", () => void reload());
usePoll(() => void reload());

watch([() => filters.value.state, () => filters.value.severity, () => filters.value.source], () => void reload());

const sourceLabel = (id: string) => sources.data.value?.find((source) => source.id === id)?.label ?? id;
const rows = computed(() => data.value ?? []);

const columns: DataTableColumn<Alert>[] = [
  { id: "title", label: "Alert", fixed: true, width: "auto", class: "whitespace-normal", sort: (a) => a.title },
  { id: "severity", label: "Severity", fixed: true, width: "7rem", sort: (a) => a.severity },
  { id: "state", label: "State", fixed: true, width: "9rem", sort: (a) => a.state },
  { id: "target", label: "Target", hide: "sm", width: "13rem", sort: (a) => `${a.target_kind}:${a.target_id}` },
  { id: "run", label: "Run", width: "5.5rem" },
  { id: "source", label: "Source", hide: "md", width: "10rem" },
  { id: "opened", label: "Opened", hide: "sm", width: "8rem", sort: (a) => Date.parse(a.opened_at) },
];

const actionError = ref("");
const busy = ref("");

async function act(alert: Alert, work: () => Promise<unknown>): Promise<void> {
  busy.value = alert.id;
  actionError.value = "";
  try {
    await work();
  } catch (cause) {
    actionError.value = describeError(cause, errors.common.unknown);
  } finally {
    busy.value = "";
    await reload();
  }
}
const acknowledge = (alert: Alert) => act(alert, () => api.acknowledgeAlert(alert.id));
const reopen = (alert: Alert) => act(alert, () => api.reopenAlert(alert.id));

const suppressing = ref<Alert | null>(null);
const suppressUntil = ref("");
function openSuppress(alert: Alert): void {
  suppressing.value = alert;
  suppressUntil.value = suppressUntilInput();
  actionError.value = "";
}
async function suppress(): Promise<void> {
  const alert = suppressing.value;
  const until = suppressUntilIso(suppressUntil.value);
  if (!alert || !until) return;
  await act(alert, () => api.suppressAlert(alert.id, until));
  if (!actionError.value) suppressing.value = null;
}
</script>

<template>
  <div>
    <PageHeader title="Alerts">
      <Button variant="outline" size="sm" :disabled="loading" @click="reload">Refresh</Button>
    </PageHeader>

    <ReadError v-if="error && !rows.length" :message="error" retry-label="Retry" @retry="reload" />
    <div v-else-if="!data" role="status" aria-label="Loading alerts" class="space-y-2">
      <Skeleton class="h-8 w-full" />
      <Skeleton class="h-8 w-full" />
    </div>
    <template v-else>
      <ActionError v-if="actionError && !suppressing" :message="actionError" class="mb-2 text-caption text-danger" />
      <form class="mb-3 flex flex-wrap items-center gap-2" @submit.prevent="reload">
        <Select v-model="filters.state">
          <SelectTrigger size="sm" class="w-40" aria-label="State"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem :value="ALL">All states</SelectItem>
            <SelectItem v-for="state in ALERT_STATES" :key="state" :value="state">{{ alertStateLabel(state) }}</SelectItem>
          </SelectContent>
        </Select>
        <Select v-model="filters.severity">
          <SelectTrigger size="sm" class="w-40" aria-label="Severity"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem :value="ALL">All severities</SelectItem>
            <SelectItem v-for="severity in ALERT_SEVERITIES" :key="severity" :value="severity">{{ alertSeverityLabel(severity) }}</SelectItem>
          </SelectContent>
        </Select>
        <Select v-model="filters.source">
          <SelectTrigger size="sm" class="w-44" aria-label="Source"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem :value="ALL">All sources</SelectItem>
            <SelectItem v-for="source in sources.data.value ?? []" :key="source.id" :value="source.id">{{ source.label }}</SelectItem>
          </SelectContent>
        </Select>
        <Input v-model="filters.targetKind" class="h-8 w-36" placeholder="Target kind" aria-label="Target kind" @change="reload" />
        <Input v-model="filters.target" class="h-8 w-40" placeholder="Target" aria-label="Target" @change="reload" />
        <Button type="submit" variant="outline" size="sm" :disabled="loading">Filter</Button>
      </form>
      <Empty v-if="!rows.length">
        <EmptyHeader><EmptyTitle>No alerts</EmptyTitle></EmptyHeader>
      </Empty>
      <DataTable
        v-else
        :columns="columns"
        :rows="rows"
        :row-key="(a) => a.id"
        :row-link="(a) => `/alerts/${a.id}`"
        :row-label="(a) => a.title"
        storage-key="alerts"
      >
        <template #cell-title="{ row }">
          <span class="block truncate font-medium">{{ row.title }}</span>
          <span v-if="row.summary" class="block truncate text-caption text-fg-muted">{{ row.summary }}</span>
        </template>
        <template #cell-severity="{ row }"><Badge :variant="alertSeverityTone(row.severity)">{{ alertSeverityLabel(row.severity) }}</Badge></template>
        <template #cell-state="{ row }"><Badge :variant="alertStateTone(row.state)">{{ alertStateLabel(row.state) }}</Badge></template>
        <template #cell-target="{ row }">
          <span class="inline-flex items-baseline gap-1">
            <span class="text-caption text-fg-muted">{{ row.target_kind }}</span>
            <span class="truncate font-mono text-caption">{{ row.target_id }}</span>
          </span>
        </template>
        <template #cell-run="{ row }">
          <RouterLink v-if="row.run_id" class="underline" :to="`/runs/${row.run_id}`" @click.stop>Run</RouterLink>
          <span v-else class="text-fg-subtle">–</span>
        </template>
        <template #cell-source="{ row }"><span class="truncate">{{ sourceLabel(row.source_id) }}</span></template>
        <template #cell-opened="{ row }"><Timestamp :at="row.opened_at" /></template>
        <template #actions="{ row }">
          <div class="flex justify-end" @click.stop @keydown.stop>
            <MoreMenu :label="`${row.title} actions`">
              <DropdownMenuItem v-if="canAcknowledge(row.state)" :disabled="busy === row.id" @select="acknowledge(row)">Acknowledge</DropdownMenuItem>
              <DropdownMenuItem v-if="canSuppress(row.state)" :disabled="busy === row.id" @select="openSuppress(row)">Suppress…</DropdownMenuItem>
              <DropdownMenuItem v-if="canReopen(row.state)" :disabled="busy === row.id" @select="reopen(row)">Reopen</DropdownMenuItem>
              <DropdownMenuItem as-child><RouterLink :to="`/alerts/${row.id}`">Open alert</RouterLink></DropdownMenuItem>
            </MoreMenu>
          </div>
        </template>
      </DataTable>
    </template>

    <Dialog :open="!!suppressing" @update:open="(open) => { if (!open) suppressing = null; }">
      <DialogContent class="sm:max-w-md">
        <DialogHeader><DialogTitle>Suppress {{ suppressing?.title }}</DialogTitle></DialogHeader>
        <form id="suppress-alert" @submit.prevent="suppress">
          <label for="suppress-until" class="mb-1 block text-label">Until</label>
          <Input id="suppress-until" v-model="suppressUntil" type="datetime-local" required />
          <ActionError v-if="actionError" :message="actionError" class="mt-2 text-caption text-danger" />
        </form>
        <DialogFooter>
          <Button type="button" variant="ghost" @click="suppressing = null">Cancel</Button>
          <Button type="submit" form="suppress-alert" :disabled="busy === suppressing?.id">Suppress</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
