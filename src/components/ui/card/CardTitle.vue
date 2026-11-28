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
    data-slot="card-title"
    :class="
      cn(
        'text-title leading-snug font-medium group-data-[size=sm]/card:text-label',
        props.class,
      )
    "
  >
    <slot />
  </component>
</template>
