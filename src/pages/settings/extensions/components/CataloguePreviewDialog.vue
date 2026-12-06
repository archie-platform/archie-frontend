<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { Package } from "@lucide/vue";
import { Tabs, TabsList, TabsPanel, TabsTab } from "@ui-sdk/vue/tabs";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { authorityCards } from "@/pages/settings/extensions/lib/authority";
import { changeHistory, previewVersion } from "@/pages/settings/extensions/lib/catalogue-preview";
import { GROUPS } from "@/pages/settings/extensions/lib/groups";
import { useExtensionsStore, type CatalogueEntry } from "@/stores/extensions";
import ExtensionAuthority from "./ExtensionAuthority.vue";
import ExtensionChanges from "./ExtensionChanges.vue";
import ExtensionOverview from "./ExtensionOverview.vue";
import ExtensionSettings from "./ExtensionSettings.vue";
import ExtensionVersionSelect from "./ExtensionVersionSelect.vue";

const props = defineProps<{ entry: CatalogueEntry | null }>();
const emit = defineEmits<{ update: [name: string]; uninstall: [entry: CatalogueEntry] }>();
const open = defineModel<boolean>("open", { required: true });
const store = useExtensionsStore();

const openingTab = (entry: CatalogueEntry | null) => (entry?.update_available ? "changes" : "overview");
const tab = ref("overview");
const version = ref("");
watch(
  [open, () => props.entry?.name],
  ([isOpen]) => {
    const entry = props.entry;
    if (!isOpen || !entry) return;
    tab.value = openingTab(entry);
    version.value = entry.update_available ? entry.latest : previewVersion(entry);
  },
  { immediate: true },
);
// A refreshed catalogue can drop the version being shown.
watch(
  () => (props.entry?.versions ?? []).map((item) => item.version).join("\u0000"),
  () => {
    if (props.entry && !(props.entry.versions ?? []).some((item) => item.version === version.value)) version.value = previewVersion(props.entry);
  },
);

const selected = computed(() => props.entry?.versions?.find((item) => item.version === version.value));
const installed = computed(() => props.entry?.versions?.find((item) => item.version === props.entry?.default_version));
const target = computed(() => (props.entry?.update_available ? props.entry.versions?.find((item) => item.version === props.entry?.latest) : undefined));
const icon = computed(() => GROUPS.find((group) => group.id === props.entry?.group)?.icon ?? Package);
const counts = computed(() => ({
  changes: props.entry?.update_available && props.entry ? changeHistory(props.entry).length - 1 : 0,
  authority: selected.value ? authorityCards(selected.value).length : 0,
  settings: selected.value?.settings?.length ?? 0,
}));

const TABS = [
  { value: "overview", label: "Overview" },
  { value: "changes", label: "Changes" },
  { value: "authority", label: "Authority" },
  { value: "settings", label: "Settings" },
] as const;
const tabs = computed(() => {
  const opening = openingTab(props.entry);
  return [...TABS.filter((item) => item.value === opening), ...TABS.filter((item) => item.value !== opening)];
});

function update(): void {
  if (!props.entry) return;
  open.value = false;
  emit("update", props.entry.name);
}
function askUninstall(): void {
  if (!props.entry) return;
  open.value = false;
  emit("uninstall", props.entry);
}
async function rollBack(): Promise<void> {
  if (props.entry?.rollback_version) await store.setDefaultVersion(props.entry.name, props.entry.rollback_version);
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="flex h-[90dvh] flex-col gap-0 overflow-hidden p-0 sm:max-w-2xl" :aria-describedby="entry?.description ? undefined : ''">
      <DialogHeader class="gap-3 p-4 pr-12">
        <div class="flex items-center gap-3">
          <span class="flex size-10 shrink-0 items-center justify-center rounded-lg bg-muted">
            <component :is="icon" class="size-5 text-fg-muted" aria-hidden="true" />
          </span>
          <div class="min-w-0">
            <DialogTitle class="text-title">{{ entry?.display_name || entry?.name }}</DialogTitle>
            <p class="text-caption text-fg-subtle"><span class="capitalize">{{ entry?.group }}</span> · {{ entry?.contract }}</p>
          </div>
        </div>
        <DialogDescription v-if="entry?.description" class="text-label">{{ entry.description }}</DialogDescription>
        <div v-if="entry" class="flex flex-wrap gap-1.5">
          <Badge v-if="entry.installed && entry.default_version" variant="ok">Installed {{ entry.default_version }}</Badge>
          <Badge v-if="entry.update_available" variant="info">Update {{ entry.latest }}</Badge>
        </div>
        <div v-if="entry?.update_available || entry?.rollback_version || entry?.installed" class="flex flex-wrap gap-2">
          <Button v-if="entry.update_available" size="sm" :disabled="!!store.busy || !target?.compatible" @click="update">Update to {{ entry.latest }}</Button>
          <Button v-if="entry.rollback_version" variant="outline" size="sm" :disabled="!!store.busy" @click="rollBack">Roll back</Button>
          <Button
            v-if="entry.installed"
            variant="outline"
            size="sm"
            class="text-danger"
            :disabled="!!store.busy"
            :aria-label="`Uninstall ${entry.display_name || entry.name} ${installed?.version ?? entry.default_version} (digest ${installed?.digest})`"
            :title="`Uninstall ${installed?.version ?? entry.default_version} (digest ${installed?.digest})`"
            @click="askUninstall"
            >Uninstall</Button
          >
        </div>
      </DialogHeader>

      <Tabs v-if="entry" v-model:value="tab" class="flex min-h-0 flex-1 flex-col">
        <TabsList aria-label="Extension details" class="flex gap-4 overflow-x-auto border-b border-border px-4">
          <TabsTab
            v-for="item in tabs"
            :key="item.value"
            :value="item.value"
            class="relative flex shrink-0 cursor-pointer items-center gap-1.5 pb-2 text-label font-medium whitespace-nowrap text-fg-muted outline-none hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring data-selected:text-foreground data-selected:after:absolute data-selected:after:inset-x-0 data-selected:after:-bottom-px data-selected:after:h-0.5 data-selected:after:bg-primary"
          >
            {{ item.label }}
            <span v-if="item.value !== 'overview' && counts[item.value]" class="rounded-sm bg-muted px-1 text-caption text-fg-muted">{{ counts[item.value] }}</span>
          </TabsTab>
        </TabsList>
        <div class="min-h-0 flex-1 overflow-y-auto p-4">
          <TabsPanel value="changes" class="outline-none"><ExtensionChanges :entry="entry" /></TabsPanel>
          <TabsPanel value="overview" class="outline-none"><ExtensionOverview :entry="entry" :version="version" /></TabsPanel>
          <TabsPanel value="authority" class="space-y-3 outline-none">
            <ExtensionVersionSelect v-model:version="version" :entry="entry" />
            <ExtensionAuthority :entry="entry" :version="version" />
          </TabsPanel>
          <TabsPanel value="settings" class="space-y-3 outline-none">
            <ExtensionVersionSelect v-model:version="version" :entry="entry" />
            <ExtensionSettings :entry="entry" :version="version" />
          </TabsPanel>
        </div>
      </Tabs>
    </DialogContent>
  </Dialog>
</template>
