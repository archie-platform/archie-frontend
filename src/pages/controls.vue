<script setup lang="ts">
import { computed } from "vue";
import { useRoute, useRouter } from "vue-router";

import PageHeader from "@/base/PageHeader.vue";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";

definePage({
  meta: {
    label: "Controls",
    description: "Hard rules, change-request rules, the basic policy, guards and action types.",
    navPath: "/controls",
    section: "controls",
  },
});

const TABS = [
  { id: "rules", path: "/controls", label: "Rules" },
  { id: "guards", path: "/controls/guards", label: "Guards" },
  { id: "action-types", path: "/controls/action-types", label: "Action types" },
] as const;

const route = useRoute();
const router = useRouter();

const isDetail = computed(
  () => route.name === "controls-guard" || route.name === "controls-action-type",
);
const activeTab = computed(() => {
  if (route.path.startsWith("/controls/guards")) return "guards";
  if (route.path.startsWith("/controls/action-types")) return "action-types";
  return "rules";
});

function navigate(id: unknown): void {
  const target = TABS.find((t) => t.id === id);
  if (target && route.path !== target.path) {
    void router.push(target.path);
  }
}
</script>

<template>
  <div>
    <template v-if="!isDetail">
      <PageHeader title="Controls" />
      <Tabs :model-value="activeTab" class="mb-4" @update:model-value="navigate">
        <TabsList variant="line" class="w-full justify-start">
          <TabsTrigger v-for="t in TABS" :key="t.id" :value="t.id" class="flex-none px-3">{{ t.label }}</TabsTrigger>
        </TabsList>
      </Tabs>
    </template>
    <RouterView />
  </div>
</template>
