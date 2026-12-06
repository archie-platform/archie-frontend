<script setup lang="ts">
import { computed } from "vue";

import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { MetadataList } from "@/components/ui/metadata-list";
import type { CatalogueEntry, SettingField } from "@/lib/api";

const props = defineProps<{ entry: CatalogueEntry; version: string }>();

const selected = computed(() => props.entry.versions?.find((item) => item.version === props.version));
const fields = computed(() => selected.value?.settings ?? []);

function isNew(field: SettingField): boolean {
  return !!selected.value?.added_settings?.some((added) => added.key === field.key);
}
function rows(field: SettingField) {
  return [
    { label: "Key", value: field.key, mono: true },
    ...(field.type ? [{ label: "Type", value: field.type }] : []),
    ...(field.options?.length ? [{ label: "Options", value: field.options.join(", "), mono: true }] : []),
    ...(field.example ? [{ label: "Example", value: field.example, mono: true }] : []),
  ];
}
</script>

<template>
  <ul v-if="fields.length" class="space-y-3">
    <li v-for="field in fields" :key="field.key">
      <Card size="sm">
        <CardHeader>
          <CardTitle class="flex flex-wrap items-center gap-2">
            {{ field.label || field.key }}
            <Badge v-if="field.required" variant="warn">Required</Badge>
            <Badge v-if="field.secret" variant="idle">Secret</Badge>
            <Badge v-if="isNew(field)" variant="info">New</Badge>
          </CardTitle>
          <CardDescription v-if="field.description">{{ field.description }}</CardDescription>
        </CardHeader>
        <CardContent>
          <MetadataList :rows="rows(field)">
            <template #value="{ row }"><span :class="row.label === 'Example' && 'whitespace-pre-wrap'">{{ row.value }}</span></template>
          </MetadataList>
        </CardContent>
      </Card>
    </li>
  </ul>
  <Empty v-else class="py-6"><EmptyHeader><EmptyTitle>No settings</EmptyTitle></EmptyHeader></Empty>
</template>
