<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SettingRow } from "@/components/ui/setting-row";
import { Switch } from "@/components/ui/switch";
import { api, type ExtensionScope } from "@/lib/api";
import { useRead } from "@/lib/use-read";
import { grants, useExtensionsStore, type CatalogueEntry } from "@/stores/extensions";
import ExtensionSettingField from "@/settings/ExtensionSettingField.vue";

/** Installs a catalogue extension in one step: the version, what it may use,
 * its settings and credentials, and who owns the installation. */
const props = defineProps<{ entry: CatalogueEntry | null; scopes: ExtensionScope[] }>();
const open = defineModel<boolean>("open", { required: true });

const store = useExtensionsStore();
const credentials = useRead(() => api.credentials());
onMounted(credentials.reload);

const version = ref("");
const scope = ref<ExtensionScope>("instance");
const installation = ref("");
const settings = ref<Record<string, string>>({});
const invalidSettings = ref<Record<string, boolean>>({});
const slots = ref<Record<string, string>>({});
const enabled = ref(true);
const installError = ref("");

const selected = computed(() => props.entry?.versions?.find((v) => v.version === version.value));
const selectedSettingKeys = computed(() => new Set((selected.value?.settings ?? []).map((spec) => spec.key)));
const credentialNames = computed(() =>
  (credentials.data.value ?? []).filter((c) => c.scope === "instance" || c.scope === scope.value).map((c) => c.name),
);
const missing = computed(() => (selected.value?.settings ?? []).some((spec) => spec.required && !(settings.value[spec.key] ?? "").trim()));
const hasInvalidSettings = computed(() => Object.entries(invalidSettings.value).some(([key, invalid]) => selectedSettingKeys.value.has(key) && invalid));

// The dialog's action closes it before its click handler runs, so the form is
// reset on open rather than on close.
watch(open, (value) => {
  if (!value || !props.entry) return;
  version.value = props.entry.latest;
  scope.value = props.scopes[0] ?? "person";
  installation.value = "";
  settings.value = {};
  invalidSettings.value = {};
  slots.value = {};
  enabled.value = true;
  installError.value = "";
});

watch(version, () => {
  const currentKeys = selectedSettingKeys.value;
  settings.value = Object.fromEntries(Object.entries(settings.value).filter(([key]) => currentKeys.has(key)));
  invalidSettings.value = Object.fromEntries(Object.entries(invalidSettings.value).filter(([key]) => currentKeys.has(key)));
}, { flush: "sync" });

async function install(): Promise<void> {
  const entry = props.entry;
  if (!entry || hasInvalidSettings.value || missing.value) return;
  installError.value = "";
  const ok = await store.installFromCatalogue(entry.name, {
    version: version.value,
    scope: scope.value,
    installation: installation.value.trim() || undefined,
    settings: Object.fromEntries(Object.entries(settings.value).filter(([key, value]) => selectedSettingKeys.value.has(key) && value.trim() !== "")),
    credentials: Object.fromEntries(Object.entries(slots.value).filter(([, value]) => value !== "")),
    enabled: enabled.value,
  });
  if (ok) open.value = false;
  else installError.value = store.error;
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="flex min-h-0 max-h-[calc(100dvh-2rem)] flex-col overflow-hidden sm:max-w-2xl" :aria-describedby="entry?.description ? undefined : ''">
      <DialogHeader class="shrink-0">
        <DialogTitle>Install {{ entry?.display_name || entry?.name }}</DialogTitle>
        <DialogDescription v-if="entry?.description">{{ entry.description }}</DialogDescription>
      </DialogHeader>
      <form id="catalogue-install" data-host-dialog-body class="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain" @submit.prevent="install">
        <SettingRow label="Version" for="install-version">
          <Select v-model="version">
            <SelectTrigger id="install-version" class="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem v-for="v in entry?.versions ?? []" :key="v.version" :value="v.version">{{ v.version }}</SelectItem>
            </SelectContent>
          </Select>
        </SettingRow>
        <SettingRow label="May use" for="install-grants">
          <ul id="install-grants" class="font-mono text-caption">
            <li v-for="line in grants(selected?.grants)" :key="line">{{ line }}</li>
          </ul>
        </SettingRow>
        <SettingRow v-if="scopes.length > 1" label="Scope" for="install-scope">
          <Select v-model="scope">
            <SelectTrigger id="install-scope" class="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem v-for="value in scopes" :key="value" :value="value">{{ value === "org" ? "Organisation" : value === "instance" ? "Instance" : "Person" }}</SelectItem>
            </SelectContent>
          </Select>
        </SettingRow>
        <SettingRow label="Name" for="install-name">
          <Input id="install-name" v-model="installation" pattern="[a-z][a-z0-9-]*" :placeholder="entry?.name" />
        </SettingRow>
        <SettingRow v-for="spec in selected?.settings ?? []" :key="spec.key" :label="spec.label || spec.key" :for="`install-set-${spec.key}`" :hint="spec.description">
          <ExtensionSettingField
            :id="`install-set-${spec.key}`"
            :spec="spec"
            :model-value="settings[spec.key] ?? ''"
            :has-value="Object.hasOwn(settings, spec.key)"
            v-model:invalid="invalidSettings[spec.key]"
            @update:model-value="(value: string) => (settings = { ...settings, [spec.key]: value })"
          />
        </SettingRow>
        <SettingRow v-for="slot in selected?.grants.credentials ?? []" :key="slot" :label="slot" :for="`install-cred-${slot}`">
          <Select :model-value="slots[slot]" @update:model-value="(value) => (slots = { ...slots, [slot]: String(value) })">
            <SelectTrigger :id="`install-cred-${slot}`" class="w-full"><SelectValue placeholder="Credential" /></SelectTrigger>
            <SelectContent>
              <SelectItem v-for="name in credentialNames" :key="name" :value="name">{{ name }}</SelectItem>
            </SelectContent>
          </Select>
        </SettingRow>
        <SettingRow label="Run" for="install-enabled"><Switch id="install-enabled" v-model="enabled" /></SettingRow>
      </form>
      <DialogFooter class="shrink-0 sm:items-center sm:justify-between">
        <p v-if="installError" role="alert" class="text-caption text-danger sm:mr-auto">{{ installError }}</p>
        <Button type="submit" form="catalogue-install" :disabled="!!store.busy || hasInvalidSettings || !version || missing">Install</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
