<script setup lang="ts">
import type { HTMLAttributes } from "vue";
import { cn } from "@/lib/utils";

/** A small coloured dot for state, in the same tones as Badge. */
const props = withDefaults(
  defineProps<{
    tone?: "ok" | "warn" | "danger" | "info" | "idle";
    /** Pulses while something is in progress. */
    live?: boolean;
    class?: HTMLAttributes["class"];
  }>(),
  { tone: "idle" },
);
const TONE = { ok: "bg-ok", warn: "bg-warn", danger: "bg-danger", info: "bg-info", idle: "bg-idle" } as const;
</script>

<template>
  <span
    aria-hidden="true"
    :class="cn('inline-block size-1.5 shrink-0 rounded-full', TONE[props.tone], props.live && 'motion-safe:animate-pulse', props.class)"
  />
</template>
