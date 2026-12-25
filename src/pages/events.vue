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
import { useSessionStore } from "@/stores/session";
import { activeTab, availableTabs, tabPath } from "@/pages/events/lib/tab-selection";

/**
 * The Events section: what arrived, where it comes from, what runs, and the
 * payloads captured for it. Each page wears its own frame (EventsFrame), which
 * renders the page's h1 above the section's tab strip; this route only decides
 * which pages exist and replaces an address that names a step this composition
 * cannot back, so the address bar never describes a panel that is not there.
 * A capture's own selection rides alongside the path (`?capture=`), so
 * returning to the Inspector lands on the record that was open.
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
    <RouterView v-if="tabs.length" />
    <Empty v-else>
      <EmptyHeader>
        <EmptyTitle>Event automation is not enabled</EmptyTitle>
      </EmptyHeader>
    </Empty>
  </div>
</template>
