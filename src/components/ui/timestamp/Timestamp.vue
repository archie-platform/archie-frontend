<script setup lang="ts">
import { computed } from "vue";
import { ago, exactTime } from "@/lib/format";
import { useAppearanceStore } from "@/stores/appearance";

/**
 * A point in time, shown relative ("5 mins ago") with the exact date and time
 * on hover, in the zone chosen under Appearance. `absolute` shows the exact
 * time instead, for logs.
 */
const props = defineProps<{ at: string | number | Date | null | undefined; absolute?: boolean }>();
const appearance = useAppearanceStore();

const date = computed(() => {
  if (!props.at) return undefined;
  const value = props.at instanceof Date ? props.at : new Date(props.at);
  return Number.isNaN(value.getTime()) || value.getFullYear() <= 1 ? undefined : value;
});
const exact = computed(() => (date.value ? exactTime(date.value, appearance.timeZone) : ""));
</script>

<template>
  <time v-if="date" :datetime="date.toISOString()" :title="exact" class="tabular-nums">{{
    absolute ? exact : ago(date)
  }}</time>
  <span v-else><span class="sr-only">Unknown</span><span aria-hidden="true">–</span></span>
</template>
