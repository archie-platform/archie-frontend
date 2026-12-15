<script setup lang="ts">
import { Alert, AlertDescription } from "../alert";
import { Button } from "../button";
import { unreachable } from "@/lib/reachability";

/**
 * The one read-error presentation: a destructive Alert where the data would
 * be, with a Retry when a reload exists. Emits retry when the button is used.
 * While Archie is not answering, the shell says so once and every panel that
 * failed for that reason stays quiet.
 */
defineProps<{ message: string; retryLabel?: string }>();
const emit = defineEmits<{ retry: [] }>();
</script>

<template>
  <Alert v-if="!unreachable" variant="destructive">
    <AlertDescription class="flex flex-wrap items-center gap-2">
      <span class="min-w-0 flex-1 [overflow-wrap:anywhere]">{{ message }}</span>
      <slot />
      <Button v-if="retryLabel" variant="link" size="xs" class="shrink-0 px-0" @click="emit('retry')">{{ retryLabel }}</Button>
    </AlertDescription>
  </Alert>
</template>
