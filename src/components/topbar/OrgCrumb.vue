<script setup lang="ts">
defineProps<{ label: string }>();
</script>

<template>
  <span class="max-w-40 truncate px-2 text-label font-medium max-sm:max-w-20" :aria-label="`Organisation: ${label}`">{{ label }}</span>
</template>
