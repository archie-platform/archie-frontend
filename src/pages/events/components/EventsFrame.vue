<script setup lang="ts">
import { computed } from "vue";

import PageHeader from "@/base/PageHeader.vue";
import NavStrip from "@/base/NavStrip.vue";
import { availableTabs, tabPath } from "@/pages/events/lib/tab-selection";
import { useSessionStore } from "@/stores/session";

/**
 * The frame every Events page wears: the page's own h1 and actions, then the
 * section's tab strip, then the content. Holding the strip here rather than in
 * the section route keeps the order title, tabs, content on each page, and the
 * strip still names each page it opens.
 */
defineProps<{ title: string }>();

const session = useSessionStore();
const items = computed(() =>
  availableTabs(session.sections).map((tab) => ({ path: tabPath(tab.id), label: tab.label })),
);
</script>

<template>
  <div>
    <PageHeader :title="title">
      <slot name="actions" />
    </PageHeader>
    <NavStrip v-if="items.length" label="How events become work" variant="line" :items="items" class="mb-4" />
    <slot />
  </div>
</template>
