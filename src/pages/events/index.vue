<script setup lang="ts">
import EventsFrame from "@/pages/events/components/EventsFrame.vue";
import EventList from "@/pages/events/components/EventList.vue";

definePage({
  name: "events",
  // Links written as /events?tab=<step> open that step's page.
  beforeEnter: (to) => {
    const { tab, ...query } = to.query;
    if (typeof tab === "string" && tab && tab !== "events") {
      return { path: `/events/${tab}`, query, replace: true };
    }
    return true;
  },
  meta: {
    label: "Events",
    description: "Events received from sources, with the runs they started.",
    navPath: "/events",
    section: "events",
  },
});
</script>

<template>
  <EventsFrame title="Events">
    <EventList />
  </EventsFrame>
</template>
