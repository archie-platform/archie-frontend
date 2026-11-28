<script setup lang="ts">
definePage({
  meta: {
    label: "Events",
    description: "Received events, their sources, and the triggers that start workflows.",
    navPath: "/events",
    section: "events",
  },
});

import { Badge } from "@/components/ui/badge";
import { enabled as captureEnabled, loading as captureLoading } from "@/pages/events/inspector/lib/state";
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute, useRouter } from "vue-router";

import PageHeader from "@/base/PageHeader.vue";
import { Button } from "@/components/ui/button";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { useLiveResource, useSessionStore } from "@/stores/session";
import { activeTab, availableTabs, stepsFor, tabPath } from "@/pages/events/lib/tab-selection";
import { loadEventCounts, type EventsCounts } from "@/pages/events/lib/counts";

/**
 * The Events surfaces: what arrived, how its fields are read, and which workflow
 * it starts. Three steps on one page rather than three sibling destinations,
 * because they are one chain read in order -- an event, the mapping that names
 * its fields, the binding that decides what runs.
 *
 * The numbered strip is the page's only navigation. The open step is the query
 * string's (`?tab=`), so a step is a link and survives a reload, and switching
 * is a `replace`: walking the chain adds no history to back out through. A
 * capture's own selection rides alongside it (`?capture=`), so returning to
 * Capture lands on the record that was open.
 *
 * Which steps exist, and which one is showing, is decided in tab-selection.ts.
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

// One count per step of the chain, for the strip and the tab chips. The reads
// and the counting live in counts.ts, so the strip, the chips and the test all
// read one source rather than three.
const counts = ref<EventsCounts>({});
// A counts read bumps the generation; one that settles after a newer read
// started is dropped.
let countsGeneration = 0;
// The capture chain's counts read routes only a capture backend serves.
const captureChain = computed(() => session.sections?.captures !== false);
async function loadCounts() {
  if (!captureChain.value) return;
  const gen = ++countsGeneration;
  const loaded = await loadEventCounts({
    captures: api.captures,
    mappings: () => api.mappings(),
  });
  if (gen !== countsGeneration) return;
  counts.value = loaded;
}
useLiveResource(null, () => void loadCounts(), 1000);
onMounted(() => void loadCounts());

const steps = computed(() => stepsFor(tabs.value));

</script>

<template>
  <div>
    <PageHeader title="Events">
      <template v-if="captureChain && !captureLoading">
        <Badge v-if="!captureEnabled" variant="warn">Capture off</Badge>
      </template>
      <Button v-if="active === 'inspector' && tabs.some((tab) => tab.id === 'sources')" as-child size="sm" variant="outline">
        <RouterLink :to="tabPath('sources')">Manage sources</RouterLink>
      </Button>
    </PageHeader>
    <Tabs :model-value="active" class="mb-4" @update:model-value="show">
      <TabsList variant="line" class="w-full justify-start" aria-label="How events become work">
        <TabsTrigger
          v-for="step in steps"
          :key="step.id"
          :value="step.id"
          :title="`${counts[step.id] ?? 0} ${step.hint}`"
          class="flex-none px-3"
          >{{ step.label }}<span class="font-mono text-caption text-fg-subtle">{{ counts[step.id] ?? "" }}</span></TabsTrigger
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
