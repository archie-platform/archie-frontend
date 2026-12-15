<script setup lang="ts">
definePage({
  name: "system-status",
  meta: {
    navPath: "/settings",
    settings: true,
    label: "Status",
    description: "Module and connector health, and the running version.",
    section: "system_status",
  },
});

import PageHeader from "@/base/PageHeader.vue";
import { ReadError } from "@/components/ui/read-error";
import { Skeleton } from "@/components/ui/skeleton";
import { useSystemHealth } from "@/lib/system-health";
import HealthTables from "@/settings/HealthTables.vue";
import StartupCard from "@/settings/StartupCard.vue";
import InstanceCard from "@/settings/InstanceCard.vue";

const { data: health, error, reload } = useSystemHealth();
</script>

<template>
  <PageHeader title="Status" />
  <div>
    <ReadError v-if="error && !health" :message="error" retry-label="Retry" class="mb-4" @retry="reload" />
    <div v-else-if="!health" role="status" aria-label="Loading status" class="space-y-2"><Skeleton class="h-8 w-full" /><Skeleton class="h-8 w-full" /></div>
    <template v-else>
      <ReadError v-if="error" :message="error" retry-label="Retry" class="mb-4" @retry="reload" />
      <InstanceCard :health="health" />
      <StartupCard />
      <HealthTables :checks="health.checks" :connectors="health.connectors" />
    </template>
  </div>
</template>
