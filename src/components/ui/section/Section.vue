<script setup lang="ts">
import type { HTMLAttributes } from "vue";

import {
  Card,
  CardAction,
  CardContent,
  CardDescription,
  CardHeader,
  CardTitle,
} from "@/components/ui/card";
import { cn } from "@/lib/utils";

/**
 * A titled block of a page: the card every page stacks. A description is for
 * context the section cannot show itself. Sections own their bottom margin, so
 * pages stack them directly.
 */
const props = defineProps<{
  title?: string;
  description?: string;
  /** Rings the section while it holds unsaved edits. */
  edited?: boolean;
  class?: HTMLAttributes["class"];
}>();
</script>

<template>
  <Card :class="cn('mb-4', props.edited && 'ring-primary/60', props.class)">
    <CardHeader v-if="title || description || $slots.action">
      <CardTitle v-if="title" as="h2">{{ title }}</CardTitle>
      <CardDescription v-if="description">{{ description }}</CardDescription>
      <CardAction v-if="$slots.action"><slot name="action" /></CardAction>
    </CardHeader>
    <CardContent>
      <slot />
    </CardContent>
  </Card>
</template>
