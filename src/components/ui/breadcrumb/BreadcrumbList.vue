<script lang="ts" setup>
import type { HTMLAttributes } from 'vue'
import { cn } from '@/lib/utils'

const props = defineProps<{
  class?: HTMLAttributes['class']
}>()
</script>

<template>
  <ol
    data-slot="breadcrumb-list"
    :class="cn('text-fg-muted gap-1.5 text-label flex flex-wrap items-center wrap-break-word', props.class)"
  >
    <slot />
  </ol>
</template>
