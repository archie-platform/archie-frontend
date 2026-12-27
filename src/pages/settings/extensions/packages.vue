<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import PageHeader from "@/base/PageHeader.vue";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { ReadError } from "@/components/ui/read-error";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { useRead } from "@/lib/use-read";
import InstallationList from "./components/InstallationList.vue";
import PackageList from "./components/PackageList.vue";

definePage({
  name: "settings-extensions-packages",
  meta: {
    navPath: "/settings",
    settings: true,
    label: "Packages",
    description: "Accepted extension packages by kind.",
    section: "extension_catalogue",
  },
});

const route = useRoute();
const router = useRouter();

// Packages are accepted per kind; the view lists one kind at a time.
const kinds = useRead(() => api.extensionKinds());
onMounted(kinds.reload);

const activeKind = ref(String(route.query.kind ?? ""));
watch(
  () => route.query.kind,
  (kind) => {
    activeKind.value = typeof kind === "string" ? kind : "";
  },
);

// The Installations tab is not a server kind; it hosts the installation
// management that used to be its own page.
const showInstallations = computed(() => activeKind.value === "installations");
const active = computed(() =>
  showInstallations.value
    ? undefined
    : (kinds.data.value ?? []).find((kind) => kind.kind === activeKind.value) ?? kinds.data.value?.[0],
);

// The open kind is in the address so a copied link reopens it.
watch(active, (kind) => {
  if (!kind || route.query.kind === kind.kind) return;
  void router.replace({ query: { ...route.query, kind: kind.kind } });
});

function selectKind(next: unknown): void {
  const kind = String(next);
  activeKind.value = kind;
  void router.replace({ query: { ...route.query, kind } });
}
</script>

<template>
  <div>
    <PageHeader title="Packages" />
    <ReadError v-if="kinds.error.value" :message="kinds.error.value" retry-label="Retry" @retry="kinds.reload" />
    <div v-else-if="!kinds.data.value" role="status" aria-label="Loading package kinds" class="space-y-2">
      <Skeleton class="h-8 w-full" />
      <Skeleton class="h-8 w-full" />
    </div>
    <template v-else-if="kinds.data.value">
      <Tabs :model-value="showInstallations ? 'installations' : (active?.kind ?? '')" class="mb-4" @update:model-value="selectKind">
        <TabsList variant="line" class="w-full flex-wrap justify-start gap-y-2 group-data-horizontal/tabs:h-auto">
          <TabsTrigger v-for="kind in kinds.data.value" :key="kind.kind" :value="kind.kind" class="flex-none px-3">{{ kind.label }}</TabsTrigger>
          <TabsTrigger value="installations" class="flex-none px-3">Installations</TabsTrigger>
        </TabsList>
      </Tabs>
      <InstallationList v-if="showInstallations" />
      <PackageList v-else-if="active" :kind="active.kind" :contract="active.contract" :noun="active.singular" />
      <Empty v-else>
        <EmptyHeader><EmptyTitle>No package kinds</EmptyTitle></EmptyHeader>
      </Empty>
    </template>
  </div>
</template>
