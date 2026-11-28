<script setup lang="ts">
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import PageHeader from "@/base/PageHeader.vue";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useExtensionsStore } from "@/stores/extensions";

definePage({
  meta: {
    navPath: "/settings",
    settings: true,
    label: "Extensions",
    description: "Installed extensions, grants and the marketplace.",
    section: "extension_catalogue",
  },
});

const TABS = [
  { id: "installations", path: "/settings/extensions", label: "Installations" },
  { id: "packages", path: "/settings/extensions/packages", label: "Packages" },
  { id: "marketplace", path: "/settings/extensions/marketplace", label: "Marketplace" },
] as const;

const route = useRoute();
const router = useRouter();
const store = useExtensionsStore();

const activeTab = computed(() => {
  if (route.path.startsWith("/settings/extensions/packages")) return "packages";
  if (route.path.startsWith("/settings/extensions/marketplace")) return "marketplace";
  return "installations";
});

function selectTab(next: unknown): void {
  const target = TABS.find((t) => t.id === next);
  if (target && route.path !== target.path) {
    void router.push(target.path);
  }
}
</script>

<template>
  <div>
    <PageHeader title="Extensions" />

    <Alert v-if="store.error" variant="destructive" class="mb-4"><AlertDescription>{{ store.error }}</AlertDescription></Alert>

    <Tabs :model-value="activeTab" class="mb-4" @update:model-value="selectTab">
      <TabsList>
        <TabsTrigger v-for="t in TABS" :key="t.id" :value="t.id">{{ t.label }}</TabsTrigger>
      </TabsList>
    </Tabs>

    <RouterView />
  </div>
</template>
