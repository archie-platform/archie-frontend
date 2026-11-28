<script setup lang="ts">
import { nextTick, ref, watch } from "vue";

/**
 * The mark stands in for the A of the name. Closed, only the mark shows;
 * open, the rest of the name slides out from behind it.
 */
const props = withDefaults(defineProps<{ open?: boolean }>(), {
  open: true,
});

const width = ref("0px");
const text = ref<HTMLElement>();

async function fit(): Promise<void> {
  await nextTick();
  width.value = props.open && text.value ? `${Math.ceil(text.value.getBoundingClientRect().width)}px` : "0px";
}

watch(() => props.open, () => void fit(), { immediate: true });
</script>

<template>
  <span class="text-foreground inline-flex items-baseline text-title leading-none font-semibold tracking-tight whitespace-nowrap">
    <svg viewBox="2 3 20 18" aria-hidden="true" class="text-brand h-[0.698em] w-[0.776em] shrink-0 self-baseline overflow-visible">
      <path d="M2 21h4l8-18h-4z" fill="currentColor" />
      <path d="M14.9 5.03 22 21h-4l-5.1-11.47z" fill="currentColor" />
      <path d="M10.47 15h3.06l1.11 2.5H9.36z" fill="currentColor" />
    </svg>
    <span class="sr-only">Archie</span>
    <span
      aria-hidden="true"
      class="-mb-[0.25em] inline-block overflow-hidden pb-[0.25em] transition-[max-width] duration-[460ms] ease-[cubic-bezier(0.2,0.7,0.2,1)]"
      :style="{ maxWidth: width }"
    >
      <span ref="text" class="inline-block w-max pl-[0.02em]">rchie</span>
    </span>
  </span>
</template>
