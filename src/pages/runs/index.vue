<script setup lang="ts">
definePage({
  name: "runs",
  meta: {
    label: "Runs",
    description: "Workflow runs, their decision trails and waiting approvals.",
    section: "runs",
  },
});

import { computed, ref } from "vue";
import ListFilter from "@/base/ListFilter.vue";
import PageHeader from "@/base/PageHeader.vue";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { ReadError } from "@/components/ui/read-error";
import { Spinner } from "@/components/ui/spinner";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { useFilteredList } from "@/lib/sys-query";
import { useLiveResource } from "@/stores/session";
import ApprovalsSection from "@/runs/ApprovalsSection.vue";
import RunTable from "@/runs/RunTable.vue";
import { ended } from "@/runs/state";

const FILTERS = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "failed", label: "Failed" },
] as const;
const filter = ref<(typeof FILTERS)[number]["value"]>("all");

const { data, error, reload, query, clear } = useFilteredList((sysQuery) => api.runs(200, undefined, sysQuery));
useLiveResource("work", () => void reload());

const shown = computed(() =>
  (data.value ?? []).filter((r) => {
    if (filter.value === "active") return !ended(r.state);
    if (filter.value === "failed") return r.state === "failed";
    return true;
  }),
);
</script>

<template>
  <div>
    <PageHeader title="Runs">
      <Tabs v-model="filter">
        <TabsList aria-label="Filter runs">
          <TabsTrigger v-for="option in FILTERS" :key="option.value" :value="option.value">{{ option.label }}</TabsTrigger>
        </TabsList>
      </Tabs>
      <ListFilter label="Filter runs" fields="id, workflow, state, error" example="state=running" />
    </PageHeader>
    <ApprovalsSection @answered="reload" />
    <ReadError v-if="error" :message="error" retry-label="Retry" @retry="reload" />
    <p v-else-if="!data" class="flex items-center gap-2 text-label text-fg-muted"><Spinner />Loading runs…</p>
    <Empty v-else-if="!shown.length">
      <EmptyHeader><EmptyTitle>{{ query ? "No run matches the filter" : filter === "all" ? "No runs" : `No ${filter} runs` }}</EmptyTitle></EmptyHeader>
      <EmptyContent v-if="query"><Button size="sm" variant="outline" @click="clear">Clear filter</Button></EmptyContent>
    </Empty>
    <RunTable v-else :rows="shown" storage-key="runs" with-workflow />
  </div>
</template>
