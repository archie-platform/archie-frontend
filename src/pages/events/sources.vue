<script setup lang="ts">
definePage({
  name: "events-sources",
  meta: {
    label: "Sources",
    description: "Sources that receive events, with their verification and capture settings.",
    navPath: "/events",
    section: "events",
  },
});

import { Plus } from "@lucide/vue";
import { ref } from "vue";

import { Button } from "@/components/ui/button";
import EventsFrame from "@/pages/events/components/EventsFrame.vue";
import SourceList from "@/pages/events/components/SourceList.vue";

// The page's title and its one action: the dialog belongs to the list, so the
// button reaches it through the component's exposed `openAdd`.
const list = ref<InstanceType<typeof SourceList> | null>(null);
</script>

<template>
  <EventsFrame title="Sources">
    <template #actions>
      <Button size="sm" @click="list?.openAdd()"><Plus data-icon="inline-start" />New source</Button>
    </template>
    <SourceList ref="list" />
  </EventsFrame>
</template>
