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

/** Two-column ops console: primary work queue and runs on the left, health and
 * onboarding on the right rail, stacked on smaller screens. */
const { data: health, error, reload } = useSystemHealth();
</script>

<template>
  <h1 class="sr-only">Dashboard</h1>
  <div class="grid min-w-0 gap-4 lg:grid-cols-[minmax(0,2fr)_minmax(18rem,1fr)] lg:items-start">
    <div class="grid min-w-0 gap-4">
      <NeedsAttentionCard />
      <RecentRunsCard />
    </div>
    <div class="grid min-w-0 gap-4">
      <HealthCard :health="health" :error="error" @retry="reload" />
      <FirstRunCard />
    </div>
  </div>
</template>
