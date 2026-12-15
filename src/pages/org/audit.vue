<script setup lang="ts">
definePage({
  name: "org-audit",
  meta: {
    navPath: "/org",
    label: "Audit log",
    description: "Append-only record of identity, access, workflow and governance events.",
    section: "org_decisions",
  },
});

import { Download } from "@lucide/vue";
import { computed, onMounted } from "vue";

import CodeView from "@/base/CodeView.vue";
import PageHeader from "@/base/PageHeader.vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { MetadataList } from "@/components/ui/metadata-list";
import { ReadError } from "@/components/ui/read-error";
import { Section } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusDot } from "@/components/ui/status-dot";
import { Timestamp } from "@/components/ui/timestamp";
import type { AuditEvent } from "@/lib/api";
import UserReference from "@/org/UserReference.vue";
import { useAuditStore } from "@/stores/audit";

const store = useAuditStore();

onMounted(() => {
  void store.load(true);
});

const hasActiveFilters = computed(() =>
  Boolean(
    store.filters.category.trim() ||
      store.filters.action.trim() ||
      store.filters.actor.trim() ||
      store.filters.since.trim() ||
      store.filters.until.trim(),
  ),
);

const columns: DataTableColumn<AuditEvent>[] = [
  { id: "at", label: "Time", fixed: true, width: "11rem", sort: (row) => row.at },
  { id: "category", label: "Category", width: "8rem", sort: (row) => row.category },
  { id: "action", label: "Action", width: "12rem", sort: (row) => row.action },
  { id: "actor_id", label: "Actor", width: "auto" },
  { id: "resource", label: "Resource", hide: "sm", width: "12rem" },
  { id: "outcome", label: "Outcome", width: "7.5rem", sort: (row) => row.outcome },
];

function outcomeTone(outcome: string): "ok" | "warn" | "danger" | "idle" {
  switch (outcome) {
    case "success":
    case "allowed":
    case "approved":
      return "ok";
    case "denied":
    case "refused":
    case "rejected":
      return "warn";
    case "error":
    case "failed":
      return "danger";
    default:
      return "idle";
  }
}

function detailRows(row: AuditEvent): { label: string; value: string; mono?: boolean }[] {
  const rows: { label: string; value: string; mono?: boolean }[] = [
    { label: "Event ID", value: row.id, mono: true },
  ];
  if (row.actor_kind) rows.push({ label: "Actor kind", value: row.actor_kind });
  if (row.trace_id) rows.push({ label: "Trace ID", value: row.trace_id, mono: true });
  return rows;
}
</script>

<template>
  <div>
    <PageHeader title="Audit log">
      <Button as-child variant="outline" size="sm">
        <a :href="store.exportUrl('jsonl')" download="audit-events.jsonl">
          <Download class="size-4" /><span>Export JSONL</span>
        </a>
      </Button>
      <Button as-child variant="outline" size="sm">
        <a :href="store.exportUrl('csv')" download="audit-events.csv">
          <Download class="size-4" /><span>Export CSV</span>
        </a>
      </Button>
    </PageHeader>

    <Section title="Filter">
      <form class="grid gap-3 sm:grid-cols-2 lg:grid-cols-5" @submit.prevent="store.load(true)">
        <div>
          <label for="audit-category" class="mb-1 block text-caption text-fg-muted">Category</label>
          <Input id="audit-category" v-model="store.filters.category" placeholder="identity, access…" />
        </div>
        <div>
          <label for="audit-action" class="mb-1 block text-caption text-fg-muted">Action</label>
          <Input id="audit-action" v-model="store.filters.action" placeholder="login, bundle.apply…" />
        </div>
        <div>
          <label for="audit-actor" class="mb-1 block text-caption text-fg-muted">Actor</label>
          <Input id="audit-actor" v-model="store.filters.actor" placeholder="Identity ID" class="font-mono" />
        </div>
        <div>
          <label for="audit-since" class="mb-1 block text-caption text-fg-muted">Since</label>
          <Input id="audit-since" v-model="store.filters.since" type="datetime-local" />
        </div>
        <div>
          <label for="audit-until" class="mb-1 block text-caption text-fg-muted">Until</label>
          <Input id="audit-until" v-model="store.filters.until" type="datetime-local" />
        </div>
        <div class="flex flex-wrap items-center gap-2 sm:col-span-2 lg:col-span-5">
          <Button type="submit" size="sm" :disabled="store.loading">Apply</Button>
          <Button
            v-if="hasActiveFilters"
            type="button"
            variant="ghost"
            size="sm"
            :disabled="store.loading"
            @click="store.resetFilters"
          >
            Reset
          </Button>
        </div>
      </form>
    </Section>

    <ReadError
      v-if="store.error"
      :message="store.error"
      retry-label="Retry"
      class="mb-4"
      @retry="store.load(true)"
    />

    <div v-else-if="store.loading && !store.events.length" role="status" aria-label="Loading audit log" class="space-y-2 py-2">
      <Skeleton class="h-9 w-full" />
      <Skeleton class="h-9 w-full" />
      <Skeleton class="h-9 w-full" />
    </div>

    <Empty v-else-if="!store.events.length" class="border border-border">
      <EmptyHeader>
        <EmptyTitle>No audit events recorded</EmptyTitle>
      </EmptyHeader>
    </Empty>

    <template v-else>
      <DataTable
        :columns="columns"
        :rows="store.events"
        :row-key="(row) => row.id"
        storage-key="org-audit"
        :initial-sort="{ id: 'at', desc: true }"
      >
        <template #cell-at="{ row }">
          <Timestamp :at="row.at" class="text-caption" />
        </template>
        <template #cell-category="{ row }">
          <Badge variant="outline">{{ row.category }}</Badge>
        </template>
        <template #cell-action="{ row }">
          <span class="font-mono text-caption">{{ row.action }}</span>
        </template>
        <template #cell-actor_id="{ row }">
          <UserReference :id="row.actor_id" :kind="row.actor_kind" fallback="system" class="text-caption" />
        </template>
        <template #cell-resource="{ row }">
          <span v-if="row.resource_kind || row.resource_id" class="font-mono text-caption text-fg-muted">
            {{ [row.resource_kind, row.resource_id].filter(Boolean).join(":") }}
          </span>
          <span v-else class="text-caption text-fg-muted">—</span>
        </template>
        <template #cell-outcome="{ row }">
          <span class="inline-flex items-center gap-1.5 text-caption">
            <StatusDot :tone="outcomeTone(row.outcome)" />
            <span>{{ row.outcome }}</span>
          </span>
        </template>
        <template #detail="{ row }">
          <MetadataList :rows="detailRows(row)" />
          <CodeView
            v-if="row.detail && Object.keys(row.detail).length"
            :code="JSON.stringify(row.detail, null, 2)"
            lang="json"
            class="mt-3"
          />
        </template>
      </DataTable>

      <div v-if="store.more" class="mt-4 flex justify-center">
        <Button variant="outline" size="sm" :disabled="store.loading" @click="store.load(false)">
          {{ store.loading ? "Loading…" : "Load older" }}
        </Button>
      </div>
    </template>
  </div>
</template>
