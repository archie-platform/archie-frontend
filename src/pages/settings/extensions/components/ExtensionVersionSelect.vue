<script setup lang="ts">
import { computed } from "vue";
import { CheckIcon, ChevronDownIcon } from "@lucide/vue";
import { Field, FieldLabel } from "@ui-sdk/vue/field";
import { Select, SelectContent, SelectItem, SelectItemIndicator, SelectTrigger, SelectValue } from "@ui-sdk/vue/select";

import type { CatalogueEntry } from "@/lib/api";
import { compareVersions } from "@/pages/settings/extensions/lib/catalogue-preview";

const props = defineProps<{ entry: CatalogueEntry }>();
const version = defineModel<string>("version", { required: true });

const options = computed(() =>
  [...(props.entry.versions ?? [])]
    .sort((a, b) => compareVersions(b.version, a.version))
    .map(({ version: value }) => {
      const tag = value === props.entry.default_version ? "installed" : value === props.entry.latest ? "latest" : "";
      return { value, label: tag ? `${value} (${tag})` : value };
    }),
);
</script>

<template>
  <Field>
    <FieldLabel class="mb-1 block text-caption font-medium text-fg-subtle uppercase">Version shown</FieldLabel>
    <Select v-model:value="version" :items="options">
      <SelectTrigger
        class="flex h-9 w-full items-center justify-between gap-1.5 rounded-lg border border-input bg-card pr-2 pl-2.5 text-label outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring"
      >
        <SelectValue />
        <ChevronDownIcon class="size-4 shrink-0 text-fg-muted" aria-hidden="true" />
      </SelectTrigger>
      <SelectContent
        class="z-50 max-h-(--available-height) w-(--anchor-width) overflow-y-auto rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-md"
      >
        <SelectItem
          v-for="option in options"
          :key="option.value"
          :value="option.value"
          class="flex cursor-default items-center justify-between gap-2 rounded-md px-2 py-1.5 text-label outline-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
        >
          {{ option.label }}
          <SelectItemIndicator><CheckIcon class="size-4" aria-hidden="true" /></SelectItemIndicator>
        </SelectItem>
      </SelectContent>
    </Select>
  </Field>
</template>
