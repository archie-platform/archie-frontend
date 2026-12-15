<script setup lang="ts">
import { CircleCheck, CircleAlert, Lock } from "@lucide/vue";
import { Button } from "@/components/ui/button";

// resolved defaults to undefined, not false: Vue casts an omitted boolean prop
// to false, which would claim "not found" for a reference nothing checked.
withDefaults(
  defineProps<{
    engine: string;
    secretKey: string;
    /** undefined while unknown; the status line is hidden. */
    resolved?: boolean;
    disabled?: boolean;
  }>(),
  { resolved: undefined },
);
defineEmits<{ change: [] }>();
</script>

<template>
  <div class="flex flex-col gap-1.5">
    <div class="flex h-9 items-center gap-2 rounded-lg border border-input bg-card px-2.5 font-mono text-label">
      <Lock class="size-3.5 shrink-0 text-fg-muted" aria-hidden="true" />
      <span class="text-fg-muted">{{ engine }}</span>
      <span class="text-fg-muted" aria-hidden="true">/</span>
      <span class="min-w-0 flex-1 truncate">{{ secretKey }}</span>
      <Button variant="ghost" size="sm" :disabled="disabled" @click="$emit('change')">Change</Button>
    </div>
    <p v-if="resolved === true" role="status" class="flex items-center gap-1.5 text-caption text-ok">
      <CircleCheck class="size-3.5" aria-hidden="true" /> Secret available</p>
    <p v-else-if="resolved === false" role="status" class="flex items-center gap-1.5 text-caption text-danger">
      <CircleAlert class="size-3.5" aria-hidden="true" /> No secret at this key. Store it in {{ engine }} or change the key.</p>
  </div>
</template>
