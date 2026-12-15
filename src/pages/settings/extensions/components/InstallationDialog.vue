<script setup lang="ts">
import ActionError from "@/components/ui/action-error/ActionError.vue";
import { computed, onMounted, ref, watch } from "vue";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SettingRow } from "@/components/ui/setting-row";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { errors } from "@/copy/errors";
import { api, describeError, type Extension, type ExtensionScope, type InstallationInput, type InstallationUpdate, type PackageView, type SettingField } from "@/lib/api";
import { fromLines, toLines } from "@/lib/lines";
import { scopeLabel } from "@/lib/scope";
import { useRead } from "@/lib/use-read";
import ExtensionSettingField from "@/settings/ExtensionSettingField.vue";
import { acceptedInstallationSettings } from "../lib/installation-settings";

/** One installation's configuration. A new installation names the accepted
 * package and the scope that owns it; an existing one changes only its
 * settings, grants and state. */
const props = defineProps<{
  extension: Extension | null;
  packages: PackageView[];
  scopes: ExtensionScope[];
}>();
const open = defineModel<boolean>("open", { required: true });
const emit = defineEmits<{ saved: [] }>();

const credentials = useRead(() => api.credentials());
onMounted(credentials.reload);

const creating = computed(() => !props.extension);
const selected = computed(() => props.packages.find((p) => p.name === packageName.value));
const selectedPackage = computed(() => props.packages.find((p) => p.name === (props.extension?.package ?? packageName.value)));
const accepted = computed(() => (selectedPackage.value?.versions ?? []).filter((v) => v.accepted));
const selectedSettings = computed(() => acceptedInstallationSettings(selectedPackage.value, version.value));
const schema = computed<SettingField[]>(() => props.extension?.settings_schema ?? selectedSettings.value.schema);
const hasDefaultVersion = computed(() => accepted.value.some((v) => v.version === selectedPackage.value?.default_version));
const versionChoice = computed(() => version.value || (hasDefaultVersion.value ? DEFAULT_VERSION : selectedSettings.value.version ?? ""));
const hasOtherSettings = computed(() => Object.keys(fromLines(other.value)).length > 0);
const contract = computed(() => props.extension?.contract ?? selected.value?.contract ?? "");
const isMCP = computed(() => contract.value === "mcp");
const scope = ref<ExtensionScope>("person");
const packageName = ref("");
const name = ref("");
const settings = ref<Record<string, string>>({});
const invalidSettings = ref<Record<string, boolean>>({});
const other = ref("");
const hasInvalidSettings = computed(() => Object.values(invalidSettings.value).some(Boolean));
const hasMissingRequiredSettings = computed(() => schema.value.some((field) =>
  field.required && !(settings.value[field.key] ?? "").trim(),
));
const slotValues = ref<Record<string, string>>({});
const NO_CREDENTIAL = "none";
/** The credential slots this installation fills: its own, the ones the package
 * declares, and for a new installation the accepted version's. */
const slots = computed<string[]>(() => {
  const e = props.extension;
  if (e) return [...new Set([...Object.keys(e.credentials ?? {}), ...(e.declared?.credentials ?? []), ...(e.accepted?.credentials ?? [])])];
  const pkg = selectedPackage.value;
  const chosen = versionChoice.value === DEFAULT_VERSION ? pkg?.default_version : versionChoice.value;
  const view = (pkg?.versions ?? []).find((v) => !!v.accepted && v.version === chosen);
  return view?.accepted?.credentials ?? view?.declared?.credentials ?? [];
});
const egress = ref("");
const url = ref("");
const tools = ref("[]");
const enabled = ref(true);
// "" runs the package default when that version is accepted.
const version = ref("");
const DEFAULT_VERSION = "default";
const busy = ref(false);
const actionError = ref("");

/** The credentials this installation may name: the instance's, plus its own
 * scope's. The server returns only the caller's organisation and person, so
 * the scope is enough to tell them apart. */
const credentialNames = computed(() =>
  (credentials.data.value ?? [])
    .filter((c) => c.scope === "instance" || c.scope === scope.value)
    .map((c) => c.name),
);

// A dialog's action closes it before its click handler runs, so the target
// outlives the open flag rather than being reset on close.
watch(open, (value) => {
  if (value) reset();
});

function reset(): void {
  const e = props.extension;
  const known = new Set((e?.settings_schema ?? []).map((field) => field.key));
  settings.value = Object.fromEntries(Object.entries(e?.settings ?? {}).filter(([key]) => known.has(key)));
  invalidSettings.value = {};
  other.value = toLines(Object.fromEntries(Object.entries(e?.settings ?? {}).filter(([key]) => !known.has(key))));
  slotValues.value = { ...(e?.credentials ?? {}) };
  egress.value = (e?.egress ?? []).join("\n");
  url.value = e?.url ?? "";
  tools.value = e?.tools ? JSON.stringify(e.tools, null, 2) : "[]";
  enabled.value = e?.enabled ?? true;
  version.value = e?.version_pinned ? (e.version ?? "") : "";
  packageName.value = e?.package ?? installable.value[0]?.name ?? "";
  scope.value = "person";
  name.value = "";
  actionError.value = "";
}

function selectPackage(value: unknown): void {
  packageName.value = String(value ?? "");
  version.value = "";
  settings.value = {};
  invalidSettings.value = {};
}
function selectVersion(value: unknown): void {
  version.value = value === DEFAULT_VERSION ? "" : String(value ?? "");
  if (creating.value) {
    settings.value = {};
    invalidSettings.value = {};
  }
}

// A package can be installed once the instance accepted a version of it.
const installable = computed(() => props.packages.filter((p) => (p.versions ?? []).some((v) => v.accepted)));

const list = (text: string) => text.split("\n").map((line) => line.trim()).filter(Boolean);

async function submit(): Promise<void> {
  if (hasInvalidSettings.value || hasMissingRequiredSettings.value) return;
  busy.value = true;
  actionError.value = "";
  try {
    const body: InstallationUpdate = {
      settings: { ...fromLines(other.value), ...Object.fromEntries(Object.entries(settings.value).filter(([, value]) => value !== "")) },
      credentials: Object.fromEntries(Object.entries(slotValues.value).filter(([, value]) => value !== "")),
      egress: list(egress.value),
      enabled: enabled.value,
      version: creating.value ? selectedSettings.value.version : version.value || undefined,
    };
    if (isMCP.value) {
      body.url = url.value.trim();
      body.tools = JSON.parse(tools.value || "[]");
    }
    if (props.extension) {
      await api.updateInstallation(props.extension.id, body);
    } else {
      const create: InstallationInput = { package: packageName.value, scope: scope.value, ...body };
      if (name.value.trim()) create.name = name.value.trim();
      await api.createInstallation(create);
    }
    emit("saved");
    open.value = false;
  } catch (cause) {
    actionError.value = cause instanceof SyntaxError ? `Tools: ${cause.message}` : describeError(cause, errors.common.unknown);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="flex min-h-0 max-h-[calc(100dvh-2rem)] flex-col overflow-hidden sm:max-w-2xl" :aria-describedby="''">
      <DialogHeader class="shrink-0"><DialogTitle>{{ creating ? "New installation" : `Edit ${extension?.name}` }}</DialogTitle></DialogHeader>
      <form id="installation-form" data-host-dialog-body class="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain" @submit.prevent="submit">
        <SettingRow v-if="creating" label="Package" for="installation-package">
          <Select :model-value="packageName" @update:model-value="selectPackage">
            <SelectTrigger id="installation-package" class="w-full"><SelectValue placeholder="Accepted package" /></SelectTrigger>
            <SelectContent>
              <SelectItem v-for="pkg in installable" :key="pkg.name" :value="pkg.name">
                {{ pkg.display_name || pkg.name }}<span v-if="pkg.display_name && pkg.display_name.toLowerCase() !== pkg.name.toLowerCase()" class="text-fg-subtle"> ({{ pkg.name }})</span>
              </SelectItem>
            </SelectContent>
          </Select>
        </SettingRow>
        <SettingRow v-else label="Package" for="installation-package-name">{{ extension?.package }}</SettingRow>
        <SettingRow v-if="accepted.length > 1" label="Version" for="installation-version">
          <Select :model-value="versionChoice" @update:model-value="selectVersion">
            <SelectTrigger id="installation-version" class="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem v-if="hasDefaultVersion" :value="DEFAULT_VERSION">Default ({{ selectedPackage?.default_version }})</SelectItem>
              <SelectItem v-for="v in accepted" :key="v.version" :value="v.version">{{ v.version }}</SelectItem>
            </SelectContent>
          </Select>
        </SettingRow>
        <SettingRow v-if="creating" label="Scope" for="installation-scope" hint="Who can use it.">
          <Select v-model="scope">
            <SelectTrigger id="installation-scope" class="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem v-for="value in scopes" :key="value" :value="value">{{ scopeLabel(value) }}</SelectItem>
            </SelectContent>
          </Select>
        </SettingRow>
        <SettingRow v-if="creating" label="Name" for="installation-name" hint="Default: the package's name.">
          <Input id="installation-name" v-model="name" pattern="[a-z0-9][a-z0-9-]*" :placeholder="selected?.name" />
        </SettingRow>
        <template v-if="isMCP">
          <SettingRow label="URL" for="installation-url"><Input id="installation-url" v-model="url" type="url" /></SettingRow>
          <SettingRow label="Tools" for="installation-tools" hint="Tools as JSON: name, kind, read_only, reversibility, summary.">
            <Textarea id="installation-tools" v-model="tools" class="font-mono" rows="5" />
          </SettingRow>
        </template>
        <SettingRow v-for="field in schema" :key="field.key" :label="field.label || field.key" :for="`installation-set-${field.key}`" :hint="field.description">
          <ExtensionSettingField
            :id="`installation-set-${field.key}`"
            :spec="field"
            :model-value="settings[field.key] ?? ''"
            :has-value="Object.hasOwn(settings, field.key)"
            v-model:invalid="invalidSettings[field.key]"
            @update:model-value="(value: string) => (settings = { ...settings, [field.key]: value })"
          />
        </SettingRow>
        <SettingRow v-if="!creating && hasOtherSettings" :label="schema.length ? 'Other settings' : 'Settings'" for="installation-settings" hint="key=value, one per line. A key ending in _ref takes engine:key.">
          <Textarea id="installation-settings" v-model="other" class="font-mono" rows="3" />
        </SettingRow>
        <SettingRow v-for="slot in slots" :key="slot" :label="slot" :for="`installation-cred-${slot}`">
          <Select :model-value="slotValues[slot] || NO_CREDENTIAL" @update:model-value="(value) => (slotValues = { ...slotValues, [slot]: value === NO_CREDENTIAL ? '' : String(value) })">
            <SelectTrigger :id="`installation-cred-${slot}`" class="w-full"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem :value="NO_CREDENTIAL">None</SelectItem>
              <SelectItem v-for="name in credentialNames" :key="name" :value="name">{{ name }}</SelectItem>
            </SelectContent>
          </Select>
        </SettingRow>
        <SettingRow label="Egress" for="installation-egress" hint="One host per line."><Textarea id="installation-egress" v-model="egress" class="font-mono" rows="2" /></SettingRow>
        <SettingRow label="Run" for="installation-enabled"><Switch id="installation-enabled" v-model="enabled" /></SettingRow>
        <ActionError v-if="actionError" :message="actionError" class="pt-2 text-caption text-danger" />
      </form>
      <DialogFooter class="shrink-0"><Button type="submit" form="installation-form" :disabled="busy || hasInvalidSettings || hasMissingRequiredSettings || (creating && !packageName)">{{ creating ? "Install" : "Save and restart" }}</Button></DialogFooter>
    </DialogContent>
  </Dialog>
</template>
