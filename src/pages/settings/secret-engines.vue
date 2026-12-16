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

import ActionError from "@/components/ui/action-error/ActionError.vue";
import PageHeader from "@/base/PageHeader.vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { MoreMenu } from "@/components/ui/more-menu";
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
];

const overrideScope = (engine: SecretEngine, scope: "org" | "person", off: boolean) => store.override(engine.id, scope, off);
</script>

<template>
  <div>
    <PageHeader title="Secret engines">
      <Button as-child variant="outline" size="sm"><RouterLink :to="packages">Manage</RouterLink></Button>
      <Button as-child variant="outline" size="sm"><RouterLink :to="marketplace">Browse</RouterLink></Button>
      <Button variant="ghost" size="icon-sm" aria-label="Refresh" title="Refresh" @click="store.load"><RotateCw /></Button>
    </PageHeader>

    <ReadError v-if="store.error" :message="store.error" retry-label="Retry" @retry="store.load" />
    <ActionError v-if="store.actionError" :message="store.actionError" class="mb-4" />
    <div v-else-if="!store.engines" role="status" aria-label="Loading secret engines" class="space-y-2">
      <Skeleton class="h-8 w-full" />
      <Skeleton class="h-8 w-full" />
    </div>
    <Empty v-else-if="!store.engines.length" class="border border-border">
      <EmptyHeader><EmptyTitle>No secret engines</EmptyTitle></EmptyHeader>
    </Empty>
    <DataTable v-else :columns="columns" :rows="store.engines" :row-key="(engine) => engine.name" storage-key="secret-engines">
      <template #cell-name="{ row }">
        <span class="font-mono text-label font-medium">{{ row.name }}</span>
        <Badge v-if="row.overridden" variant="idle" class="ml-1.5">Switched off</Badge>
      </template>
      <template #cell-version="{ row }"><span class="font-mono">{{ row.version || "–" }}</span></template>
      <template #cell-scope="{ row }"><Badge variant="outline">{{ scopeLabel(row.scope) }}</Badge></template>
      <template #actions="{ row }">
        <Button v-if="row.editable" as-child variant="ghost" size="sm">
          <RouterLink :to="{ path: '/settings/extensions', query: { configure: row.id } }">Configure</RouterLink>
        </Button>
        <MoreMenu
          v-if="!row.editable && ((row.overridden_by?.length ?? 0) > 0 || (row.can_override?.length ?? 0) > 0)"
          :label="`${row.name} use`"
        >
          <template v-for="scope in row.overridden_by ?? []" :key="`restore-${scope}`">
            <DropdownMenuItem @select="overrideScope(row, scope, false)">Use again {{ scope === 'org' ? 'for the organisation' : 'for me' }}</DropdownMenuItem>
          </template>
          <template v-for="scope in row.can_override ?? []" :key="`off-${scope}`">
            <DropdownMenuItem v-if="!(row.overridden_by?.length)" @select="overrideScope(row, scope, true)">Switch off {{ scope === 'org' ? 'for the organisation' : 'for me' }}</DropdownMenuItem>
          </template>
        </MoreMenu>
      </template>
    </DataTable>
  </div>
</template>
