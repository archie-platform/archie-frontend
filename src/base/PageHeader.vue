<script setup lang="ts">
/**
 * A page's title row: the H1, then everything that controls the page's list --
 * its view selector, its filter and its primary action, in that order. One place
 * on every page, so the operator looks in the same spot. A control that belongs
 * to one card goes in that card's header instead.
 *
 * `as` demotes the title to an h2 on pages that sit under a section's own h1
 * (the Organisation and Events frames), so a page never renders two h1s.
 */
withDefaults(defineProps<{ title: string; as?: "h1" | "h2" }>(), { as: "h1" });
</script>

<template>
  <header class="mb-4 flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-2">
    <component :is="as" class="text-title leading-tight font-semibold tracking-tight sm:text-title sm:leading-7">{{ title }}</component>
    <div v-if="$slots.default" class="flex flex-wrap items-center gap-2">
      <slot />
    </div>
  </header>
</template>
