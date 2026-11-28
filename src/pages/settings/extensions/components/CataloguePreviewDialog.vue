<script setup lang="ts">
import { computed, ref, watch } from "vue";

import { Badge } from "@/components/ui/badge";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { MetadataList } from "@/components/ui/metadata-list";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SettingRow } from "@/components/ui/setting-row";
import { grants, type CatalogueEntry } from "@/stores/extensions";
import { previewVersion } from "@/pages/settings/extensions/lib/catalogue-preview";

const props = defineProps<{ entry: CatalogueEntry | null }>();
const open = defineModel<boolean>("open", { required: true });

const version = ref("");
watch(
  [
    open,
    () => props.entry?.name,
    () => props.entry?.default_version,
    () => props.entry?.latest,
    () => props.entry?.versions.map((item) => item.version).join("\u0000"),
  ],
  ([isOpen]) => {
    if (isOpen && props.entry) version.value = previewVersion(props.entry);
  },
  { immediate: true },
);

const selected = computed(() =>
  props.entry?.versions.find((item) => item.version === version.value),
);
const entryDetails = computed(() => {
  const entry = props.entry;
  if (!entry) return [];
  return [
    { label: "Package", value: entry.name, mono: true },
    { label: "Contract", value: entry.contract, mono: true },
    { label: "Group", value: entry.group },
    { label: "Latest", value: entry.latest, mono: true },
    ...(entry.default_version && entry.default_version !== entry.latest ? [{ label: "Default", value: entry.default_version, mono: true }] : []),
    { label: "Installed", value: entry.installed ? "Yes" : "No" },
    { label: "Update", value: entry.update_available ? entry.latest : "None" },
  ];
});
const versionDetails = computed(() => {
  const item = selected.value;
  return item
    ? [
        { label: "Digest", value: item.digest, mono: true },
        { label: "Registered", value: item.registered ? "Yes" : "No" },
      ]
    : [];
});
const authority = computed(() => grants(selected.value?.grants));
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="flex max-h-[90dvh] flex-col overflow-hidden sm:max-w-2xl">
      <DialogHeader>
        <DialogTitle>{{ entry?.display_name || entry?.name }}</DialogTitle>
        <DialogDescription>{{ entry?.description || "Manifest metadata and authority." }}</DialogDescription>
      </DialogHeader>

      <div class="min-h-0 flex-1 space-y-5 overflow-y-auto p-1">
        <MetadataList :rows="entryDetails" />

        <SettingRow v-if="entry?.versions.length" label="Version" for="catalogue-preview-version">
          <Select v-model="version">
            <SelectTrigger id="catalogue-preview-version" class="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem v-for="item in entry.versions" :key="item.version" :value="item.version">{{ item.version }}</SelectItem>
            </SelectContent>
          </Select>
        </SettingRow>

        <MetadataList v-if="selected" :rows="versionDetails" />

        <section v-if="selected" aria-labelledby="catalogue-preview-authority">
          <h3 id="catalogue-preview-authority" class="mb-2 text-label font-semibold">Authority</h3>
          <ul class="space-y-1 font-mono text-caption">
            <li v-for="line in authority" :key="line">{{ line }}</li>
            <li v-if="!authority.length" class="font-sans text-fg-muted">None declared</li>
          </ul>
        </section>

        <section v-if="selected?.settings.length" aria-labelledby="catalogue-preview-settings">
          <h3 id="catalogue-preview-settings" class="mb-2 text-label font-semibold">Settings</h3>
          <ul class="divide-y divide-border">
            <li v-for="field in selected.settings" :key="field.key" class="space-y-1 py-2 first:pt-0 last:pb-0">
              <div class="flex flex-wrap items-center gap-2">
                <span class="font-medium">{{ field.label || field.key }}</span>
                <span class="font-mono text-caption text-fg-subtle">{{ field.key }}</span>
                <Badge v-if="field.required" variant="outline">Required</Badge>
                <Badge v-if="field.secret" variant="idle">Secret</Badge>
                <span v-if="field.type" class="text-caption text-fg-muted">{{ field.type }}</span>
              </div>
              <p v-if="field.description" class="text-caption text-fg-muted">{{ field.description }}</p>
              <p v-if="field.options?.length" class="text-caption text-fg-muted">Options: {{ field.options.join(", ") }}</p>
            </li>
          </ul>
        </section>
      </div>
    </DialogContent>
  </Dialog>
</template>
