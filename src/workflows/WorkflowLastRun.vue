<script setup lang="ts">
import { StatusDot } from "@/components/ui/status-dot";
import { Timestamp } from "@/components/ui/timestamp";
import { stateLabel } from "@/runs/state";

/** A workflow's newest run: how it stands, when it started, and a link to it. */
defineProps<{ to?: string; state?: string; tone?: "ok" | "warn" | "danger" | "info" | "idle"; at?: string; running?: number; known: boolean }>();
</script>

<template>
  <RouterLink v-if="to" :to="to" class="inline-flex min-w-0 flex-col gap-0.5 rounded-sm hover:underline focus-visible:outline-2 focus-visible:outline-ring" :aria-label="`Latest run, ${stateLabel(state ?? '')}`" @click.stop>
    <span class="flex items-center gap-1.5 text-label">
      <StatusDot :tone="running ? 'info' : tone" :live="!!running" />{{ running ? `${running} running` : stateLabel(state ?? "") }}
    </span>
    <Timestamp :at="at" class="text-caption text-fg-subtle" />
  </RouterLink>
  <span v-else-if="known" class="text-caption text-fg-subtle">Never run</span>
</template>
