<script setup lang="ts">
definePage({
  name: "events-triggers",
  meta: {
    label: "Triggers",
    description: "Triggers that start workflows from events and schedules.",
    navPath: "/events",
    section: "events",
  },
});

import { Plus } from "@lucide/vue";
import { ref } from "vue";

import PageHeader from "@/base/PageHeader.vue";
import { Button } from "@/components/ui/button";
import TriggerList from "@/pages/events/components/TriggerList.vue";

// The page's title and its one action: the dialog belongs to the list, so the
// button reaches it through the component's exposed `open`.
const list = ref<InstanceType<typeof TriggerList> | null>(null);
</script>

<template>
  <div>
    <PageHeader title="Triggers">
      <Button size="sm" @click="list?.open()"><Plus data-icon="inline-start" />New trigger</Button>
    </PageHeader>
    <TriggerList ref="list" />
  </div>
</template>
