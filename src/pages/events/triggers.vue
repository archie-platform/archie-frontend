<script setup lang="ts">
import TriggerList from "@/pages/events/components/TriggerList.vue";

definePage({
  name: "events-triggers",
  meta: {
    label: "Triggers",
    description: "Triggers that start workflows from events and schedules.",
    navPath: "/events",
    section: "events",
  },
});
</script>

<template>
  <TriggerList />
</template>
