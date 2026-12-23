<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { ChevronRight } from "@lucide/vue";
import { RouterLink } from "vue-router";

import { Button } from "@/components/ui/button";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { ReadError } from "@/components/ui/read-error";
import { Section } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { LIST_PAGE_SIZE } from "@/lib/page-sizes";
import { useRead } from "@/lib/use-read";
import { ended } from "@/runs/state";
import RunTable from "@/runs/RunTable.vue";
import { useLiveResource } from "@/stores/session";

/** The latest runs, newest first, filtered to all, those still going, or
 * those that failed. The table is the Runs page's, so a run reads the same
 * wherever the operator meets it. */
const { data, error, reload } = useRead(() => api.runs(LIST_PAGE_SIZE));
onMounted(reload);
useLiveResource("work", () => void reload());

const FILTERS = [
  { value: "all", label: "All" },
  { value: "active", label: "Active" },
  { value: "failed", label: "Failed" },
] as const;
const filter = ref<(typeof FILTERS)[number]["value"]>("all");

const shown = computed(() =>
  (data.value ?? []).filter((r) => {
    if (filter.value === "active") return !ended(r.state);
    if (filter.value === "failed") return r.state === "failed";
    return true;
  }),
);
const running = computed(() => (data.value ?? []).filter((r) => r.state === "running").length);
</script>

<template>
  <ReadError v-if="error && !data" :message="error" retry-label="Retry" @retry="reload" />
  <Section v-else :title="running ? `Runs · ${running} running` : 'Runs'" class="mb-0">
    <template #action>
      <div class="flex flex-wrap items-center gap-2">
        <Tabs v-model="filter">
          <TabsList aria-label="Filter runs">
            <TabsTrigger v-for="option in FILTERS" :key="option.value" :value="option.value">{{ option.label }}</TabsTrigger>
          </TabsList>
        </Tabs>
        <Button variant="ghost" size="xs" class="text-fg-muted hover:text-foreground" as-child>
          <RouterLink to="/runs" class="inline-flex items-center gap-0.5 hover:underline">
            <span>All runs</span>
            <ChevronRight class="size-3.5" aria-hidden="true" />
          </RouterLink>
        </Button>
      </div>
    </template>
    <div v-if="!data" role="status" aria-label="Loading runs" class="space-y-2"><Skeleton class="h-8 w-full" /><Skeleton class="h-8 w-full" /></div>
    <Empty v-else-if="!shown.length"><EmptyHeader><EmptyTitle>{{ filter === "all" ? "No runs yet" : `No ${filter} runs` }}</EmptyTitle></EmptyHeader></Empty>
    <div v-else class="max-h-[28rem] overflow-y-auto">
      <RunTable :rows="shown" storage-key="dashboard-runs" with-workflow sticky-header collapse-empty-error />
    </div>
  </Section>
</template>
