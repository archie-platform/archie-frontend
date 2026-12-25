<script setup lang="ts">
definePage({
  name: "events-schedules",
  meta: {
    label: "Schedules",
    description: "Cron, interval and one-shot schedules that start workflows.",
    navPath: "/events",
    section: "events",
  },
});

import { Plus } from "@lucide/vue";
import { ref } from "vue";

import { Button } from "@/components/ui/button";
import EventsFrame from "@/pages/events/components/EventsFrame.vue";
import ScheduleList from "@/pages/events/components/ScheduleList.vue";

// The page's title and its one action: the dialog belongs to the list, so the
// button reaches it through the component's exposed `open`.
const list = ref<InstanceType<typeof ScheduleList> | null>(null);
</script>

<template>
  <EventsFrame title="Schedules">
    <template #actions>
      <Button size="sm" @click="list?.open()"><Plus data-icon="inline-start" />New schedule</Button>
    </template>
    <ScheduleList ref="list" />
  </EventsFrame>
</template>
