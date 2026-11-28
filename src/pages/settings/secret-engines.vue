<script setup lang="ts">
definePage({
  name: "settings-secret-engines",
  meta: {
    navPath: "/settings",
    settings: true,
    label: "Secret engines",
    section: "secret_engines",
    description: "Where secrets are read from: engines, their keys and health.",
  },
});

import { Spinner } from "@/components/ui/spinner";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { onMounted } from "vue";
import { useIntervalFn } from "@vueuse/core";
import PageHeader from "@/base/PageHeader.vue";
import { Button } from "@/components/ui/button";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useSecretEnginesStore } from "@/stores/secret-engines";

const store = useSecretEnginesStore();
onMounted(store.load);
useIntervalFn(store.load, 15_000);
</script>

<template>
  <PageHeader title="Secret engines">
    <Button variant="outline" size="sm" @click="store.load">Refresh</Button>
  </PageHeader>
  <p class="mb-4 text-label text-fg-muted">
    <RouterLink :to="{ path: '/settings/extensions/packages', query: { kind: 'secret-engines' } }" class="underline">Manage secret engines</RouterLink>
    ·
    <RouterLink :to="{ path: '/settings/extensions/marketplace', query: { kind: 'secret-engines' } }" class="underline">Browse secret engines</RouterLink>
  </p>
  <Alert v-if="store.error" variant="destructive"><AlertDescription>{{ store.error }}</AlertDescription></Alert>
  <Empty v-else-if="store.engines && !store.engines.length"><EmptyHeader><EmptyTitle>No secret engines installed</EmptyTitle></EmptyHeader></Empty>
  <Table v-else-if="store.engines">
    <TableHeader><TableRow><TableHead>Engine</TableHead><TableHead>Version</TableHead><TableHead>Source</TableHead></TableRow></TableHeader>
    <TableBody><TableRow v-for="engine in store.engines" :key="engine.name"><TableCell class="font-mono">{{ engine.name }}</TableCell><TableCell class="font-mono">{{ engine.version || '–' }}</TableCell><TableCell>{{ engine.source }}</TableCell></TableRow></TableBody>
  </Table>
  <p v-else class="flex items-center gap-2 text-label text-fg-subtle"><Spinner />Loading engine report…</p>
</template>
