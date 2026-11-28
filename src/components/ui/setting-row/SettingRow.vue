<script setup lang="ts">
import { cn } from "@/lib/utils";

defineProps<{
  label: string;
  hint?: string;
  /** id of the control, so the label targets it. */
  for?: string;
  /** Risky settings are tinted without moving the row's content. */
  tone?: "default" | "danger";
  class?: string;
}>();
</script>

<template>
  <div
    :class="
      cn(
        'relative isolate grid items-center gap-2 border-t border-border py-4 md:grid-cols-[17rem_minmax(0,1fr)] md:gap-8',
        tone === 'danger' &&
          'border-t-transparent before:pointer-events-none before:absolute before:inset-y-0 before:-inset-x-3 before:-z-10 before:rounded-md before:border before:border-danger/40 before:bg-danger-soft',
        $props.class,
      )
    "
  >
    <div class="min-w-0">
      <label :for="$props.for" class="text-label font-medium text-foreground">{{ label }}</label>
      <p v-if="hint" class="mt-0.5 text-caption leading-normal text-fg-subtle">{{ hint }}</p>
    </div>
    <div class="min-w-0">
      <slot />
    </div>
  </div>
</template>
