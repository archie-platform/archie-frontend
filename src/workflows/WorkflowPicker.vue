<script setup lang="ts">
import { SuggestInput } from "@/components/ui/suggest-input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

defineProps<{ value: string; workflows: { id: string; name: string }[]; label: string; class?: string; editable?: boolean }>();
const emit = defineEmits<{ pick: [string] }>();
</script>

<template>
  <template v-if="editable">
    <SuggestInput :model-value="value" :options="workflows.map((entry) => entry.name)" :aria-label="label" :class="$props.class" placeholder="Workflow name or {{ reference }}" @update:model-value="emit('pick', $event)" />
  </template>
  <Select v-else :model-value="value || undefined" @update:model-value="emit('pick', String($event))">
    <SelectTrigger :aria-label="label" :class="$props.class"><SelectValue placeholder="Choose workflow" /></SelectTrigger>
    <SelectContent>
      <SelectItem v-if="value && !workflows.some((entry) => entry.name === value)" :value="value" disabled>{{ value }} (unavailable)</SelectItem>
      <SelectItem v-for="entry in workflows" :key="entry.id" :value="entry.name">{{ entry.name }}</SelectItem>
    </SelectContent>
  </Select>
</template>
