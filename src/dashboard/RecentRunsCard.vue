<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useRouter } from "vue-router";

import { Badge } from "@/components/ui/badge";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { ReadError } from "@/components/ui/read-error";
import { Section } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Timestamp } from "@/components/ui/timestamp";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { useRead } from "@/lib/use-read";
import { ended, stateTone } from "@/runs/state";
import { useLiveResource } from "@/stores/session";

/** The latest runs, newest first, filtered to all, those still going, or
 * those that failed. */
const router = useRouter();
const { data, error, reload } = useRead(() => api.runs(50));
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
      <Tabs v-model="filter">
        <TabsList aria-label="Filter runs">
          <TabsTrigger v-for="option in FILTERS" :key="option.value" :value="option.value">{{ option.label }}</TabsTrigger>
        </TabsList>
      </Tabs>
    </template>
    <div v-if="!data" role="status" aria-label="Loading runs" class="space-y-2"><Skeleton class="h-8 w-full" /><Skeleton class="h-8 w-full" /></div>
    <div v-else class="max-h-[28rem] overflow-y-auto">
      <Table>
        <TableHeader class="sticky top-0 z-10 bg-card">
          <TableRow>
            <TableHead>Workflow</TableHead>
            <TableHead>State</TableHead>
            <TableHead>Detail</TableHead>
            <TableHead>Started</TableHead>
          </TableRow>
        </TableHeader>
        <TableBody>
          <TableRow v-if="!shown.length">
            <TableCell colspan="4">
              <Empty><EmptyHeader><EmptyTitle>{{ filter === "all" ? "No runs yet" : `No ${filter} runs` }}</EmptyTitle></EmptyHeader></Empty>
            </TableCell>
          </TableRow>
          <TableRow v-for="run in shown" :key="run.id" class="cursor-pointer" @click="router.push(`/runs/${run.id}`)">
            <TableCell class="font-medium">
              <RouterLink :to="`/runs/${run.id}`" class="rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-ring" @click.stop>{{ run.workflow }}</RouterLink>
            </TableCell>
            <TableCell><Badge :variant="stateTone(run.state)">{{ run.state }}</Badge></TableCell>
            <TableCell class="w-[55%] max-w-0"><span class="block truncate" :title="run.error || run.detail || undefined">{{ run.error || run.detail }}</span></TableCell>
            <TableCell><Timestamp :at="run.created_at" /></TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>
  </Section>
</template>
