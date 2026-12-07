<script setup lang="ts">
definePage({
  meta: {
    label: "Events",
    description: "Received events, their sources, and the triggers that start workflows.",
    navPath: "/events",
    section: "events",
  },
});

import { computed, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { useSessionStore } from "@/stores/session";
import { activeTab, availableTabs, tabPath } from "@/pages/events/lib/tab-selection";

/**
 * The Events section: what arrived, where it comes from, what runs, the
 * payloads captured for it, and the mappings that name its fields.
 *
 * The strip above the route is the section's navigation and wears each page's
 * own name, so the strip, the sidebar and the address agree; the page below
 * names itself and carries its own actions. The open page is the path's, which
 * makes a step a link that survives a reload; switching is a `replace`, so
 * walking the section adds no history to back out through. A capture's own
 * selection rides alongside it (`?capture=`), so returning to the Inspector
 * lands on the record that was open.
 *
 * Which pages exist, and which one is showing, is decided in tab-selection.ts.
 */
const route = useRoute();
const router = useRouter();

const session = useSessionStore();
const tabs = computed(() => availableTabs(session.sections));
const requested = computed(() => {
  const segment = route.path.replace(/^\/events\/?/, "").split("/")[0];
  return segment || "events";
});
const active = computed(() => activeTab(requested.value, tabs.value));

// The strip is navigation, so a step is a push like any other page change.
function show(id: unknown): void {
  const next = String(id);
  if (!next || next === requested.value) return;
  void router.push(tabPath(next));
}

// A URL naming a step this composition cannot back -- a bookmark from a fuller
// deployment, or a capability that went away -- is replaced with the step that
// is actually available, so the address bar never describes a panel that is not
// there.
watch(
  [active, requested],
  ([tab, asked]) => {
    if (tab && tab !== asked) void router.replace(tabPath(tab));
  },
  { immediate: true },
);
</script>

<template>
  <div>
    <Tabs :model-value="active" class="mb-4" @update:model-value="show">
      <TabsList variant="line" class="w-full justify-start" aria-label="How events become work">
        <TabsTrigger
          v-for="tab in tabs"
          :key="tab.id"
          :value="tab.id"
          class="flex-none px-3"
          >{{ tab.label }}</TabsTrigger
        >
      </TabsList>
    </Tabs>

    <RouterView v-if="tabs.length" />
    <Empty v-else>
      <EmptyHeader>
        <EmptyTitle>Event automation is not enabled</EmptyTitle>
      </EmptyHeader>
    </Empty>
  </div>
</template>
