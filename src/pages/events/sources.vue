<script setup lang="ts">
import SourceList from "@/pages/events/components/SourceList.vue";

definePage({
  name: "events-sources",
  meta: {
    label: "Sources",
    description: "Webhook and connector sources that deliver events.",
    navPath: "/events",
    section: "events",
  },
});
</script>

<template>
  <SourceList />
</template>
