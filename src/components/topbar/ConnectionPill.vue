<script setup lang="ts">
import { storeToRefs } from "pinia";
import { computed } from "vue";

import { StatusDot } from "@/components/ui/status-dot";
import { useSessionStore } from "@/stores/session";

// Silent while the stream is live or opening for the first time; only a lost
// stream is worth the operator's attention. The dot shows at every width —
// at phone width the bar has no room for the word, so the label appears from
// sm up and the dot carries the state alone.
const { streamState } = storeToRefs(useSessionStore());
const label = computed(() => (streamState.value === "unavailable" ? "Disconnected" : "Reconnecting"));
</script>

<template>
  <span
    v-if="streamState === 'reconnecting' || streamState === 'unavailable'"
    role="status"
    :aria-label="label"
    :title="label"
    class="inline-flex items-center gap-1.5 px-1 text-caption max-sm:px-0"
    :class="streamState === 'unavailable' ? 'text-danger' : 'text-warn'"
  >
    <StatusDot :tone="streamState === 'unavailable' ? 'danger' : 'warn'" live />
    <span class="max-sm:hidden">{{ label }}</span>
    <span class="sm:hidden" aria-hidden="true">{{ streamState === "unavailable" ? "Offline" : "Retrying" }}</span>
  </span>
</template>
