<script setup lang="ts">
definePage({
  name: "dashboard",
  meta: {
    label: "Dashboard",
    description: "Health, what waits on a person, and recent runs.",
    section: "home",
  },
});

import { useSystemHealth } from "@/lib/system-health";

import HealthCard from "@/dashboard/HealthCard.vue";
import FirstRunCard from "@/onboarding/FirstRunCard.vue";
import NeedsAttentionCard from "@/dashboard/NeedsAttentionCard.vue";
import RecentRunsCard from "@/dashboard/RecentRunsCard.vue";

/** What is wrong, what waits on you, then what ran. */
const { data: health, error, reload } = useSystemHealth();
</script>

<template>
  <h1 class="sr-only">Home</h1>
  <div class="mx-auto grid max-w-5xl min-w-0 gap-4">
    <FirstRunCard />
    <HealthCard :health="health" :error="error" @retry="reload" />
    <NeedsAttentionCard />
    <RecentRunsCard />
  </div>
</template>
