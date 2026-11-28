<script setup lang="ts">
import { Progress } from "@/components/ui/progress";
import { delivered, type DeliveredCounts } from "@/lib/delivered";

/** How many of a workflow's runs finished their work, in words and a bar. */
const props = defineProps<{ counts: DeliveredCounts; runs?: number }>();
const done = () => delivered(props.counts);
</script>

<template>
  <div v-if="runs" class="flex min-w-28 flex-col gap-1">
    <span class="text-label tabular-nums">{{ done() }} of {{ runs }} delivered</span>
    <Progress :model-value="Math.round((done() / runs) * 100)" aria-hidden="true" class="h-1" />
  </div>
</template>
