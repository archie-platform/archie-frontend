<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import PageHeader from "@/base/PageHeader.vue";
import { ReadError } from "@/components/ui/read-error";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { useRead } from "@/lib/use-read";
import PackageList from "./components/PackageList.vue";

definePage({
  name: "settings-extensions-packages",
  meta: {
    navPath: "/settings",
    settings: true,
    label: "Extension packages",
    description: "Accepted extension packages by kind.",
    section: "extension_catalogue",
  },
});

const route = useRoute();
const router = useRouter();

// Packages are accepted per kind; the view lists one kind at a time.
const kinds = useRead(() => api.extensionKinds());
onMounted(kinds.reload);

const pathGroups = computed(() => {
  const byGroup = new Map<string, { id: string; label: string; kinds: { kind: string; label: string; singular: string; contract: string }[] }>();
  for (const kind of kinds.data.value ?? []) {
    const group = byGroup.get(kind.group) ?? { id: kind.group, label: kind.group[0]!.toUpperCase() + kind.group.slice(1), kinds: [] };
    group.kinds.push(kind);
    byGroup.set(kind.group, group);
  }
  return [...byGroup.values()];
});

const activeKind = ref(String(route.query.kind ?? ""));
watch(
  () => route.query.kind,
  (kind) => {
    activeKind.value = typeof kind === "string" ? kind : "";
  },
);

const active = computed(() => (kinds.data.value ?? []).find((kind) => kind.kind === activeKind.value) ?? kinds.data.value?.[0]);

function selectKind(next: unknown): void {
  const kind = String(next);
  activeKind.value = kind;
  void router.replace({ query: { ...route.query, kind } });
}
</script>

<template>
  <div>
    <PageHeader title="Extension packages" />
    <ReadError v-if="kinds.error.value" :message="kinds.error.value" retry-label="Retry" @retry="kinds.reload" />
    <template v-else-if="active">
      <Tabs :model-value="active.kind" class="mb-4" @update:model-value="selectKind">
        <div class="flex flex-wrap gap-x-6 gap-y-3">
          <div v-for="group in pathGroups" :key="group.id">
            <h2 class="mb-1 text-caption text-fg-subtle">{{ group.label }}</h2>
            <TabsList variant="line" class="justify-start">
              <TabsTrigger v-for="kind in group.kinds" :key="kind.kind" :value="kind.kind" class="flex-none px-3">{{ kind.label }}</TabsTrigger>
            </TabsList>
          </div>
        </div>
      </Tabs>
      <PackageList :kind="active.kind" :contract="active.contract" :noun="active.singular" />
    </template>
  </div>
</template>
