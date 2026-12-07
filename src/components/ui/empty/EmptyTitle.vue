<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "@/lib/utils";

const props = withDefaults(
  defineProps<{
    class?: HTMLAttributes["class"];
    /** The heading level, for the rare empty state that is the page's own
     * content; by default this is not a heading, so an empty list does not add
     * a peer of the section heading to the outline. */
    as?: string;
  }>(),
  { as: "p" },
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
