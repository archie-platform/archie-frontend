<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "@/lib/utils";

defineProps<{
  class?: HTMLAttributes["class"];
}>();
</script>

<template>
  <p
    data-slot="empty-description"
    :class="
      cn(
        'text-label/relaxed text-fg-muted [&>a]:underline [&>a]:underline-offset-4 [&>a:hover]:text-link',
        $attrs.class ?? '',
      )
    "
  >
    <slot />
  </p>
</template>
