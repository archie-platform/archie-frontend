<script setup lang="ts">
definePage({
  name: "runs",
  meta: {
    label: "Runs",
    description: "Workflow runs, their decision trails and waiting approvals.",
    section: "runs",
  },
});

import ListFilter from "@/base/ListFilter.vue";
import PageHeader from "@/base/PageHeader.vue";
import { Button } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { ReadError } from "@/components/ui/read-error";
import { Spinner } from "@/components/ui/spinner";
import { api } from "@/lib/api";
import { useFilteredList } from "@/lib/sys-query";
import { useLiveResource } from "@/stores/session";
import ApprovalsSection from "@/runs/ApprovalsSection.vue";
import RunTable from "@/runs/RunTable.vue";

const { data, error, reload, query, clear } = useFilteredList((sysQuery) => api.runs(200, undefined, sysQuery));
useLiveResource("work", () => void reload());
</script>

<template>
  <div>
    <PageHeader title="Runs">
      <ListFilter label="Filter runs" fields="id, workflow, state, error" example="state=running" />
    </PageHeader>
    <ApprovalsSection @answered="reload" />
    <ReadError v-if="error" :message="error" retry-label="Retry" @retry="reload" />
    <p v-else-if="!data" class="flex items-center gap-2 text-label text-fg-muted"><Spinner />Loading runs…</p>
    <Empty v-else-if="!data.length">
      <EmptyHeader><EmptyTitle>{{ query ? "No run matches the filter" : "No runs" }}</EmptyTitle></EmptyHeader>
      <EmptyContent v-if="query"><Button size="sm" variant="outline" @click="clear">Clear filter</Button></EmptyContent>
    </Empty>
    <RunTable v-else :rows="data" storage-key="runs" with-workflow />
  </div>
</template>
