<script setup lang="ts">
/** Every page's title, with its actions on the same line. */
defineProps<{ title: string }>();
</script>

<template>
  <header class="mb-4 flex min-h-9 flex-wrap items-center justify-between gap-x-4 gap-y-2">
    <h1 class="text-title leading-tight font-semibold tracking-tight sm:text-title sm:leading-7">{{ title }}</h1>
    <div v-if="$slots.default" class="flex flex-wrap items-center gap-2">
      <slot />
    </div>
  </header>
</template>
