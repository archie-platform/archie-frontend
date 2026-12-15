<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";
import { Plus } from "@lucide/vue";

import PageHeader from "@/base/PageHeader.vue";
import LinkedChannels from "@/accounts/LinkedChannels.vue";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Input } from "@/components/ui/input";
import { ReadError } from "@/components/ui/read-error";
import type { ExtensionScope } from "@/lib/api";
import { useExtensionsStore, type CatalogueEntry } from "@/stores/extensions";
import { useOrgStore } from "@/stores/org";
import CatalogueInstallDialog from "./components/CatalogueInstallDialog.vue";
import CataloguePreviewDialog from "./components/CataloguePreviewDialog.vue";
import ExtensionsMarketplace from "./components/ExtensionsMarketplace.vue";
import PackageVersionsDialog from "./components/PackageVersionsDialog.vue";
import UninstallDialog from "./components/UninstallDialog.vue";

definePage({
  name: "settings-extensions-marketplace",
  meta: {
    navPath: "/settings",
    settings: true,
    label: "Marketplace",
    description: "Extensions the configured catalogue offers.",
    section: "extension_catalogue",
  },
});

const store = useExtensionsStore();
const org = useOrgStore();
const channelInstalls = computed(() => store.extensions.filter((ext) => ext.capabilities?.links_accounts));
onMounted(() => void Promise.all([store.load(), org.loadOrg()]));

// A new installation may be owned by the instance when the caller administers
// it, by their organisation when they own it, and always by themselves.
const scopes = computed<ExtensionScope[]>(() => {
  const out: ExtensionScope[] = [];
  if (org.instanceAdmin) out.push("instance");
  if (org.org?.role === "owner") out.push("org");
  out.push("person");
  return out;
});

const sourceLocation = ref("");
const sourceKey = ref("");
watch(
  () => store.source,
  (view) => {
    sourceLocation.value = view.source?.location ?? "";
    sourceKey.value = view.source?.public_key ?? "";
  },
  { immediate: true },
);
async function saveSource(): Promise<void> {
  if (await store.saveSource(sourceLocation.value.trim(), sourceKey.value.trim())) {
    sourceLocation.value = store.source.source?.location ?? "";
    sourceKey.value = store.source.source?.public_key ?? "";
  }
}

const installing = ref<CatalogueEntry | null>(null);
const installOpen = ref(false);
function openInstall(entry: CatalogueEntry): void {
  installing.value = entry;
  installOpen.value = true;
}

const previewName = ref("");
const previewing = computed(() => store.catalogue.find((entry) => entry.name === previewName.value) ?? null);
const previewOpen = ref(false);
function openPreview(entry: CatalogueEntry): void {
  previewName.value = entry.name;
  previewOpen.value = true;
}

const versionsOf = ref("");
const versionsOpen = ref(false);
function openVersions(name: string): void {
  versionsOf.value = name;
  versionsOpen.value = true;
}

const uninstalling = ref<CatalogueEntry | null>(null);
const uninstallOpen = ref(false);
function openUninstall(entry: CatalogueEntry): void {
  uninstalling.value = entry;
  uninstallOpen.value = true;
}
</script>

<template>
  <div>
    <PageHeader title="Marketplace" />
    <ReadError v-if="store.installedError" :message="store.installedError" retry-label="Retry" class="mb-3" @retry="store.loadInstalled" />
    <Collapsible v-if="org.instanceAdmin" class="mb-3" :default-open="!store.source.configured && !!store.catalogueError">
      <CollapsibleTrigger class="inline-flex h-8 max-w-full min-w-0 cursor-pointer items-center text-caption text-fg-muted">
        <span class="shrink-0">Catalogue source</span><span v-if="store.source.default" class="ml-1.5 shrink-0">(Archipelago)</span><span v-else-if="store.source.source?.location" class="ml-1.5 min-w-0 truncate font-mono text-fg-subtle" :title="store.source.source.location">({{ store.source.source.location }})</span>
      </CollapsibleTrigger>
      <CollapsibleContent>
        <form class="mt-2 flex flex-wrap items-end gap-2" @submit.prevent="saveSource">
          <Input v-model="sourceLocation" class="max-w-96 font-mono" placeholder="https://… or /path/to/catalogue.json" aria-label="Catalogue location" />
          <Input v-model="sourceKey" class="max-w-96 font-mono" placeholder="base64 Ed25519 public key" aria-label="Catalogue public key" />
          <Button type="submit" size="sm" :disabled="!!store.busy"><Plus data-icon="inline-start" />Save</Button>
          <Button v-if="store.source.default === false" type="button" variant="outline" size="sm" :disabled="!!store.busy" @click="store.resetSource()">Reset to Archipelago</Button>
        </form>
      </CollapsibleContent>
    </Collapsible>
    <ReadError v-if="store.catalogueError" message="The catalogue couldn't be read." retry-label="Retry" @retry="store.loadCatalogue()">
      <details class="w-full basis-full text-caption">
        <summary class="cursor-pointer text-fg-muted">Cause</summary>
        <p class="mt-1 font-mono [overflow-wrap:anywhere]">{{ store.catalogueError }}</p>
      </details>
    </ReadError>
    <ExtensionsMarketplace v-else @install="openInstall" @versions="openVersions" @preview="openPreview" @uninstall="openUninstall" />
    <LinkedChannels v-if="channelInstalls.length" :key="channelInstalls.map((ext) => ext.id).join(',')" class="mt-4" />

    <CataloguePreviewDialog v-model:open="previewOpen" :entry="previewing" @update="openVersions" @uninstall="openUninstall" />
    <CatalogueInstallDialog v-model:open="installOpen" :entry="installing" :scopes="scopes" />
    <PackageVersionsDialog v-model:open="versionsOpen" :name="versionsOf" />
    <UninstallDialog v-model:open="uninstallOpen" :entry="uninstalling" />
  </div>
</template>
