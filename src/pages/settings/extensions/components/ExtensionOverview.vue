<script setup lang="ts">
import { computed } from "vue";

import { CodeBlockCopyButton } from "@/components/ui/code-block";
import { MetadataList } from "@/components/ui/metadata-list";
import { Section } from "@/components/ui/section";
import type { CatalogueEntry } from "@/lib/api";

const props = defineProps<{ entry: CatalogueEntry; version: string }>();

const selected = computed(() => props.entry.versions?.find((item) => item.version === props.version));
const pkg = computed(() => [
  { label: "Name", value: props.entry.name, mono: true },
  { label: "Contract", value: props.entry.contract, mono: true },
  { label: "Group", value: props.entry.group },
]);
const versions = computed(() => [
  { label: "Installed", value: props.entry.installed ? props.entry.default_version || "Yes" : "No", mono: !!props.entry.default_version },
  { label: "Latest", value: props.entry.latest, mono: true },
]);
const release = computed(() => {
  const item = selected.value;
  if (!item) return [];
  return [
    { label: "Digest", value: item.digest, mono: true },
    { label: "Fetched", value: item.registered ? "Yes" : "No" },
    ...(item.released ? [{ label: "Released", value: item.released }] : []),
    ...(item.min_archie ? [{ label: "Needs archie", value: item.min_archie, mono: true }] : []),
  ];
});

function shortDigest(digest: string): string {
  return digest.length > 24 ? `${digest.slice(0, 15)}…${digest.slice(-4)}` : digest;
}
</script>

<template>
  <div class="flex flex-col gap-3">
    <Section title="Package" class="mb-0"><MetadataList :rows="pkg" /></Section>
    <Section title="Versions" class="mb-0"><MetadataList :rows="versions" /></Section>
    <Section v-if="selected" :title="`Release ${selected.version}`" class="mb-0">
      <MetadataList :rows="release">
        <template #value="{ row }">
          <span v-if="row.label === 'Digest'" class="flex items-center gap-1">
            <code class="min-w-0 truncate rounded bg-muted px-1.5 py-0.5" :title="row.value">{{ shortDigest(row.value ?? "") }}</code>
            <CodeBlockCopyButton :value="row.value ?? ''" />
          </span>
          <template v-else>{{ row.value }}</template>
        </template>
      </MetadataList>
    </Section>
  </div>
</template>
