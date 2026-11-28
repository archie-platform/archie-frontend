<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "@/lib/utils";

const props = withDefaults(
  defineProps<{
    class?: HTMLAttributes["class"];
    /** The heading level, so pages keep a real heading structure. */
    as?: string;
  }>(),
  { as: "h2" },
);
</script>

<template>
  <component
    :is="props.as"
    data-slot="empty-title"
    :class="
      cn('text-label font-medium tracking-tight', props.class)
    "
  >
    <slot />
  </component>
</template>
