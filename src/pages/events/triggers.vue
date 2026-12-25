<script setup lang="ts">
definePage({
  name: "events-triggers",
  meta: {
    label: "Triggers",
    description: "Event triggers, their status and approval.",
    navPath: "/events",
    section: "events",
  },
});

import { Plus } from "@lucide/vue";
import { ref } from "vue";

import { Button } from "@/components/ui/button";
import EventsFrame from "@/pages/events/components/EventsFrame.vue";
import TriggerList from "@/pages/events/components/TriggerList.vue";

// The page's title and its one action: the dialog belongs to the list, so the
// button reaches it through the component's exposed `open`.
const list = ref<InstanceType<typeof TriggerList> | null>(null);
</script>

<template>
  <EventsFrame title="Triggers">
    <template #actions>
      <Button size="sm" @click="list?.open()"><Plus data-icon="inline-start" />New trigger</Button>
    </template>
    <TriggerList ref="list" />
  </EventsFrame>
</template>
