<script setup lang="ts">
definePage({
  name: "org-decisions",
  meta: {
    section: "org_decisions",
    label: "Access decisions",
    navPath: "/org",
    description: "Access requests the policy chain allowed or refused, newest first.",
  },
});

import { storeToRefs } from "pinia";
import { computed, onMounted } from "vue";

import PageHeader from "@/base/PageHeader.vue";
import { Badge } from "@/components/ui/badge";
import { ReadError } from "@/components/ui/read-error";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Section } from "@/components/ui/section";
import { Spinner } from "@/components/ui/spinner";
import { Timestamp } from "@/components/ui/timestamp";
import { useDecisionsStore } from "@/stores/decisions";
import UserReference from "@/org/UserReference.vue";
import { decisionResource, type AccessDecision } from "@/audit/decisions";

const store = useDecisionsStore();
const { decisions, filters, more, loading, error } = storeToRefs(store);

// Decider labels come from the access vocabulary; unknown ids show raw.
const deciderLabel = (id: string): string => store.policyTerm(id)?.label ?? id;
const deciderNote = (id: string): string => store.policyTerm(id)?.description ?? "";

// The server reports whether older decisions match, not how many exist.
const shown = computed(() =>
  more.value
    ? `Showing the newest ${decisions.value.length} decisions; older ones exist, and sorting covers only these.`
    : `Showing all ${decisions.value.length} matching decisions.`,
);

// The widths sum under the 1136px card at 1440, so no column scrolls away.
const columns: DataTableColumn<AccessDecision>[] = [
  { id: "at", label: "When", fixed: true, width: "8rem", sort: (d) => d.at },
  { id: "principal", label: "Principal", fixed: true, width: "auto", class: "whitespace-normal" },
  { id: "outcome", label: "Outcome", width: "6.5rem" },
  { id: "action", label: "Action", width: "9rem" },
  { id: "resource", label: "Resource", width: "11rem", class: "whitespace-normal" },
  { id: "level", label: "Level", width: "5rem" },
  { id: "policies", label: "Deciding policies", hide: "md", width: "11rem", class: "whitespace-normal" },
  { id: "count", label: "Count", width: "5rem", sort: (d) => d.count },
];

onMounted(() => void store.load());
</script>

<template>
  <div>
    <PageHeader title="Access decisions" as="h2">
      <Button variant="outline" size="sm" :disabled="loading" @click="store.load()">Refresh</Button>
    </PageHeader>

    <ReadError v-if="error" :message="error" retry-label="Retry" class="mb-4" @retry="store.load()" />

    <Section>
      <form class="mb-3 flex flex-wrap items-center gap-2" @submit.prevent="store.load()">
        <Input v-model="filters.principal" class="w-48" aria-label="Principal" placeholder="Principal" />
        <Input v-model="filters.action" class="w-36" aria-label="Action" placeholder="Action" />
        <Input v-model="filters.kind" class="w-36" aria-label="Resource kind" placeholder="Resource kind" />
        <Select v-model="filters.outcome">
          <SelectTrigger class="w-32" aria-label="Outcome"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem value="any">Any outcome</SelectItem>
            <SelectItem value="allowed">Allowed</SelectItem>
            <SelectItem value="denied">Denied</SelectItem>
          </SelectContent>
        </Select>
        <Input v-model="filters.since" type="datetime-local" class="w-52" aria-label="From" />
        <Input v-model="filters.until" type="datetime-local" class="w-52" aria-label="Until" />
        <Button type="submit" size="sm" :disabled="loading">Filter</Button>
        <Button type="button" variant="outline" size="sm" :disabled="loading" @click="store.clear()">Clear</Button>
      </form>
      <div class="flex flex-col gap-3">
        <p v-if="decisions.length" class="text-caption text-fg-muted">{{ shown }}</p>
        <p v-if="loading && !decisions.length" class="flex items-center gap-2 text-label text-fg-muted">
          <Spinner />Loading decisions…
        </p>
        <Empty v-else-if="!error && !decisions.length">
          <EmptyHeader><EmptyTitle>No decisions recorded</EmptyTitle></EmptyHeader>
        </Empty>
        <DataTable
          v-else-if="!error || decisions.length"
          :columns="columns"
          :rows="decisions"
          :row-key="(d) => `${d.at}:${d.principal}:${d.action}:${d.kind}:${d.resource}:${d.outcome}`"
          storage-key="decisions"
        >
          <template #empty>
            <Empty><EmptyHeader><EmptyTitle>No decisions recorded</EmptyTitle></EmptyHeader></Empty>
          </template>
          <template #cell-at="{ row }"><Timestamp :at="row.at" /></template>
          <template #cell-outcome="{ row }">
            <Badge :variant="row.outcome === 'allowed' ? 'ok' : 'danger'">{{ row.outcome === "allowed" ? "Allowed" : "Denied" }}</Badge>
          </template>
          <template #cell-action="{ row }"><span class="font-mono text-caption">{{ row.action }}</span></template>
          <template #cell-principal="{ row }"><UserReference :id="row.principal" class="text-caption" /></template>
          <template #cell-resource="{ row }"><span class="font-mono text-caption">{{ decisionResource(row) }}</span></template>
          <template #cell-level="{ row }"><Badge variant="idle">{{ row.level }}</Badge></template>
          <template #cell-policies="{ row }">
            <span v-if="!row.policies?.length" class="text-caption text-fg-muted">–</span>
            <span v-else class="inline-flex min-w-0 flex-wrap items-center gap-1 text-caption">
              <Badge variant="idle">{{ deciderLabel(row.policies[0].id) }}</Badge>
              <span class="text-fg-muted">{{ row.policies[0].level }}</span>
              <Popover v-if="row.policies.length > 1">
                <PopoverTrigger as-child>
                  <Button
                    type="button"
                    variant="ghost"
                    class="h-auto rounded-sm p-0"
                    :aria-label="`All ${row.policies.length} deciding policies`"
                  >
                    <Badge variant="idle">+{{ row.policies.length - 1 }}</Badge>
                  </Button>
                </PopoverTrigger>
                <PopoverContent align="start" class="w-72 text-caption">
                  <div v-for="decider in row.policies" :key="`${decider.id}:${decider.level}`" class="mb-2 last:mb-0">
                    <p class="font-medium">{{ deciderLabel(decider.id) }}</p>
                    <p class="text-fg-muted">
                      {{ decider.level }}<template v-if="deciderNote(decider.id)"> · {{ deciderNote(decider.id) }}</template>
                    </p>
                  </div>
                </PopoverContent>
              </Popover>
            </span>
          </template>
          <template #cell-count="{ row }"><span class="tabular-nums">{{ row.count }}</span></template>
        </DataTable>
        <Button v-if="more" variant="outline" size="sm" class="self-start" :disabled="loading" @click="store.load(true)">
          {{ loading ? "Loading…" : "Load older" }}
        </Button>
      </div>
    </Section>
  </div>
</template>
