<script setup lang="ts">
definePage({
  name: "settings-secret-engines",
  meta: {
    navPath: "/settings",
    settings: true,
    label: "Secret engines",
    section: "secret_engines",
    description: "Installed secret engines.",
  },
});

import { onMounted } from "vue";
import { useIntervalFn } from "@vueuse/core";
import { RotateCw } from "@lucide/vue";

import PageHeader from "@/base/PageHeader.vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { ReadError } from "@/components/ui/read-error";
import { Skeleton } from "@/components/ui/skeleton";
import { scopeLabel } from "@/lib/scope";
import { useSecretEnginesStore, type SecretEngine } from "@/stores/secret-engines";

const store = useSecretEnginesStore();
onMounted(store.load);
useIntervalFn(store.load, 15_000);

const packages = { path: "/settings/extensions/packages", query: { kind: "secret-engines" } };
const marketplace = { path: "/settings/extensions/marketplace", query: { kind: "secret-engines" } };

const columns: DataTableColumn<SecretEngine>[] = [
  { id: "name", label: "Engine", fixed: true, sort: (engine) => engine.name },
  { id: "version", label: "Version", width: "8rem", sort: (engine) => engine.version ?? "" },
  { id: "scope", label: "Scope", hide: "sm", width: "9rem", sort: (engine) => engine.scope },
  { id: "source", label: "Source", width: "9rem", sort: (engine) => (engine.managed ? "Catalogue" : "By path") },
];
</script>

<template>
  <div>
    <PageHeader title="Secret engines">
      <Button as-child variant="ghost" size="sm"><RouterLink :to="packages">Manage</RouterLink></Button>
      <Button as-child variant="outline" size="sm"><RouterLink :to="marketplace">Browse</RouterLink></Button>
      <Button variant="ghost" size="icon-sm" aria-label="Refresh" title="Refresh" @click="store.load"><RotateCw /></Button>
    </PageHeader>

    <ReadError v-if="store.error" :message="store.error" retry-label="Retry" @retry="store.load" />
    <div v-else-if="!store.engines" role="status" aria-label="Loading secret engines" class="space-y-2">
      <Skeleton class="h-8 w-full" />
      <Skeleton class="h-8 w-full" />
    </div>
    <Empty v-else-if="!store.engines.length">
      <EmptyHeader><EmptyTitle>No secret engines</EmptyTitle></EmptyHeader>
      <EmptyContent><Button as-child variant="outline" size="sm"><RouterLink :to="marketplace">Browse</RouterLink></Button></EmptyContent>
    </Empty>
    <DataTable v-else :columns="columns" :rows="store.engines" :row-key="(engine) => engine.name" storage-key="secret-engines">
      <template #cell-name="{ row }"><span class="font-mono text-label font-medium">{{ row.name }}</span></template>
      <template #cell-version="{ row }"><span class="font-mono">{{ row.version || "–" }}</span></template>
      <template #cell-scope="{ row }"><Badge variant="outline">{{ scopeLabel(row.scope) }}</Badge></template>
      <template #cell-source="{ row }"><Badge :variant="row.managed ? 'outline' : 'idle'">{{ row.managed ? "Catalogue" : "By path" }}</Badge></template>
    </DataTable>
  </div>
</template>
