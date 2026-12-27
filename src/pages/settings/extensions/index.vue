<script setup lang="ts">
import ActionError from "@/components/ui/action-error/ActionError.vue";
import { computed, onMounted, ref } from "vue";
import { RouterLink, useRoute } from "vue-router";
import { ChevronRight, Pencil, Plus, Settings2, Trash2 } from "@lucide/vue";

import PageHeader from "@/base/PageHeader.vue";
import LinkedChannels from "@/accounts/LinkedChannels.vue";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Item, ItemGroup } from "@/components/ui/item";
import { MoreMenu } from "@/components/ui/more-menu";
import { ReadError } from "@/components/ui/read-error";
import { Section } from "@/components/ui/section";
import { SettingRow } from "@/components/ui/setting-row";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import type { Extension, ExtensionScope, SettingField } from "@/lib/api";
import { fromLines, toLines } from "@/lib/lines";
import { stateTone } from "@/runs/state";
import { grants, stage, useExtensionsStore } from "@/stores/extensions";
import { useOrgStore } from "@/stores/org";
import ExtensionSettingField from "@/settings/ExtensionSettingField.vue";
import InstallationDialog from "./components/InstallationDialog.vue";
import PackageVersionsDialog from "./components/PackageVersionsDialog.vue";
import { stateText } from "./lib/state";

definePage({
  name: "settings-extensions",
  beforeEnter: (to) => {
    const { tab, ...query } = to.query;
    if (tab === "packages") return { path: "/settings/extensions/packages", query, replace: true };
    if (tab === "marketplace") return { path: "/settings/extensions/marketplace", query, replace: true };
    if (tab === "installations") return { path: "/settings/extensions", query, replace: true };
    if (!tab && typeof to.query.kind === "string" && to.query.kind) {
      return { path: "/settings/extensions/packages", query, replace: true };
    }
    return true;
  },
  meta: {
    navPath: "/settings",
    settings: true,
    label: "Installed",
    description: "Extensions installed on this instance, their grants and settings.",
    section: "extension_catalogue",
  },
});

const route = useRoute();
const store = useExtensionsStore();
const org = useOrgStore();
// An installed connector that links accounts can be linked from here, so
// nobody has to find the account page first.
const channelInstalls = computed(() => store.extensions.filter((ext) => ext.capabilities?.links_accounts));
onMounted(async () => {
  await Promise.all([store.loadInstalled(), org.loadOrg()]);
  const configureId = String(route.query.configure ?? "");
  if (configureId) {
    const target = store.extensions.find((ext) => ext.id === configureId);
    if (target?.editable) openSettings(target);
  }
});

// A new installation may be owned by the instance when the caller administers
// it, by their organisation when they own it, and always by themselves.
const scopes = computed<ExtensionScope[]>(() => {
  const out: ExtensionScope[] = [];
  if (org.instanceAdmin) out.push("instance");
  if (org.org?.role === "owner") out.push("org");
  out.push("person");
  return out;
});
const scopeLabels: Record<ExtensionScope, string> = { instance: "Instance", org: "Organisation", person: "Person" };

const versionsOf = ref("");
const versionsOpen = ref(false);
function openVersions(name: string): void {
  versionsOf.value = name;
  versionsOpen.value = true;
  void store.loadPackages();
  void store.loadCatalogue();
}
// Versions belong to the package, which only an instance administrator
// changes.
const managesVersions = (extension: Extension) => org.instanceAdmin && extension.managed === true;

const installation = ref<Extension | null>(null);
const installationOpen = ref(false);
function openInstallation(extension: Extension | null = null): void {
  installation.value = extension;
  installationOpen.value = true;
  void store.loadPackages();
}
async function reload(): Promise<void> {
  await store.loadInstalled();
}

async function overrideInstallation(extension: Extension, scope: "org" | "person", off: boolean): Promise<void> {
  await store.overrideInstallation(extension.id, scope, off);
}

function overrideScope(extension: Extension, scope: ExtensionScope, off: boolean): Promise<void> {
  return scope === "org" || scope === "person" ? overrideInstallation(extension, scope, off) : Promise.resolve();
}

const editing = ref<Extension | null>(null);
const settingsOpen = ref(false);
const schema = ref<SettingField[]>([]);
const values = ref<Record<string, string>>({});
const invalidSettings = ref<Record<string, boolean>>({});
const other = ref("");
const hasInvalidSettings = computed(() => Object.values(invalidSettings.value).some(Boolean));
const hasMissingRequiredSettings = computed(() => schema.value.some((field) => field.required && !(values.value[field.key] ?? "").trim()));
const hasOtherSettings = computed(() => Object.keys(fromLines(other.value)).length > 0);
// The page's banner sits behind this dialog, so a save the server refuses is
// reported here or not at all.
const saveError = ref("");
function openSettings(extension: Extension): void {
  editing.value = extension;
  schema.value = extension.settings_schema ?? [];
  const known = new Set(schema.value.map((field) => field.key));
  values.value = Object.fromEntries(Object.entries(extension.settings ?? {}).filter(([key]) => known.has(key)));
  invalidSettings.value = {};
  saveError.value = "";
  other.value = toLines(Object.fromEntries(Object.entries(extension.settings ?? {}).filter(([key]) => !known.has(key))));
  settingsOpen.value = true;
}
async function saveSettings(): Promise<void> {
  if (!editing.value || hasInvalidSettings.value || hasMissingRequiredSettings.value) return;
  const settings = {
    ...fromLines(other.value),
    ...Object.fromEntries(Object.entries(values.value).filter(([, value]) => value !== "")),
  };
  saveError.value = "";
  if (await store.saveSettings(editing.value, settings)) settingsOpen.value = false;
  else saveError.value = store.actionError;
}

const removing = ref<Extension | null>(null);
const removePackage = ref(false);
function askRemove(extension: Extension): void {
  removing.value = extension;
  // An instance installation is what makes the package usable, so removing it
  // removes the package too. A narrower installation is its own configuration.
  removePackage.value = extension.scope === "instance";
}
// The dialog outlives the click: Reka closes an AlertDialogAction before its
// click handler runs, so the confirm is a plain button that closes on success.
async function remove(): Promise<void> {
  const target = removing.value;
  if (!target) return;
  if (removePackage.value) await store.remove(target.name);
  else await store.removeInstallation(target.id);
  removing.value = null;
}

const tones = {
  accept: { tone: "warn", label: "Authority not accepted" },
  disabled: { tone: "idle", label: "Disabled" },
  enabled: { tone: undefined, label: "" },
} as const;
</script>

<template>
  <div>
    <PageHeader title="Installed" />
    <ReadError v-if="store.installedError" :message="store.installedError" retry-label="Retry" @retry="store.loadInstalled" />
    <Section>
      <div class="mb-2 flex justify-end">
        <Button size="icon-sm" variant="ghost" aria-label="New installation" title="New installation" @click="openInstallation()"><Plus /></Button>
      </div>
      <ItemGroup aria-label="Installations">
        <Item v-for="extension in store.extensions" :key="extension.id" as="li" variant="outline">
          <div class="min-w-0 w-full @3xl:w-auto @3xl:flex-1">
            <p class="flex min-w-0 items-baseline gap-1.5 text-label font-medium">
              <span class="truncate">{{ extension.display_name || extension.name }}</span>
              <span class="font-mono text-caption text-fg-subtle">{{ extension.version }}</span>
              <Badge v-if="extension.version_pinned" variant="outline" class="ml-1">Pinned</Badge>
            </p>
            <p v-if="extension.package !== extension.name" class="truncate font-mono text-caption text-fg-subtle">{{ extension.package }}</p>
            <p v-if="extension.description" class="text-caption text-fg-subtle">{{ extension.description }}</p>
            <p class="truncate font-mono text-caption text-fg-subtle" :title="extension.digest">{{ extension.digest.slice(0, 12) }}</p>
            <Collapsible v-if="extension.declared">
              <CollapsibleTrigger as-child>
                <Button variant="ghost" size="sm" class="-ml-2 px-2 text-caption font-normal text-fg-subtle">
                  <ChevronRight class="transition-transform group-data-[state=open]/button:rotate-90" />
                  Declared authority
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <ul class="font-mono text-caption text-fg-subtle">
                  <li v-for="line in grants(extension.declared)" :key="line">{{ line }}</li>
                </ul>
              </CollapsibleContent>
            </Collapsible>
            <Collapsible v-if="extension.accepted">
              <CollapsibleTrigger as-child>
                <Button variant="ghost" size="sm" class="-ml-2 px-2 text-caption font-normal text-fg-subtle">
                  <ChevronRight class="transition-transform group-data-[state=open]/button:rotate-90" />
                  Accepted authority
                </Button>
              </CollapsibleTrigger>
              <CollapsibleContent>
                <ul class="font-mono text-caption text-fg-subtle">
                  <li v-for="line in grants(extension.accepted)" :key="line">{{ line }}</li>
                </ul>
              </CollapsibleContent>
            </Collapsible>
          </div>
          <Badge variant="outline">{{ scopeLabels[extension.scope] }}</Badge>
          <Badge v-if="extension.overridden" variant="idle">Switched off</Badge>
          <Badge v-if="tones[stage(extension)].tone" :variant="tones[stage(extension)].tone">{{ tones[stage(extension)].label }}</Badge>
          <Badge :variant="stateTone(extension.state === 'running' ? 'succeeded' : extension.state)" :title="extension.error || undefined">{{ stateText(extension.state) }}</Badge>
          <Switch
            v-if="extension.editable"
            :model-value="!!extension.enabled"
            :disabled="!!store.busy || stage(extension) === 'accept'"
            :aria-label="`Enable ${extension.name}`"
            @update:model-value="(value: boolean) => store.setEnabled(extension, value)"
          />
          <Tooltip v-if="extension.editable && extension.settings_schema?.length">
            <TooltipTrigger as-child>
              <Button variant="ghost" size="icon" :aria-label="`Settings for ${extension.name}`" :disabled="!!store.busy" @click="openSettings(extension)">
                <Settings2 />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Settings</TooltipContent>
          </Tooltip>
          <Tooltip v-if="extension.editable">
            <TooltipTrigger as-child>
              <Button
                variant="ghost"
                size="icon"
                :aria-label="`Edit ${extension.name}`"
                :disabled="!!store.busy"
                @click="openInstallation(extension)"
              >
                <Pencil />
              </Button>
            </TooltipTrigger>
            <TooltipContent>Edit</TooltipContent>
          </Tooltip>
          <MoreMenu
            v-if="managesVersions(extension) || (!extension.editable && ((extension.overridden_by?.length ?? 0) > 0 || (extension.can_override?.length ?? 0) > 0))"
            :label="`${extension.name} use`"
          >
            <DropdownMenuItem v-if="managesVersions(extension)" @select="openVersions(extension.package)">Versions</DropdownMenuItem>
            <template v-for="scope in extension.editable ? [] : (extension.overridden_by ?? [])" :key="`restore-${scope}`">
              <DropdownMenuItem @select="overrideScope(extension, scope, false)"
                >Use again {{ scope === 'org' ? 'for the organisation' : 'for me' }}</DropdownMenuItem
              >
            </template>
            <template v-for="scope in extension.editable ? [] : (extension.can_override ?? [])" :key="`off-${scope}`">
              <DropdownMenuItem v-if="!(extension.overridden_by?.length)" @select="overrideScope(extension, scope, true)"
                >Switch off {{ scope === 'org' ? 'for the organisation' : 'for me' }}</DropdownMenuItem
              >
            </template>
          </MoreMenu>
          <Tooltip v-if="extension.editable">
            <TooltipTrigger as-child>
              <Button
                variant="ghost"
                size="icon"
                :aria-label="`Remove ${extension.name}`"
                :disabled="!!store.busy"
                @click="askRemove(extension)"
                ><Trash2
              /></Button>
            </TooltipTrigger>
            <TooltipContent>Remove</TooltipContent>
          </Tooltip>
        </Item>
        <li v-if="store.installedLoading && !store.extensions.length" class="py-3 text-label text-fg-muted" role="status">Loading installations…</li>
        <li v-else-if="!store.extensions.length && !store.installedError">
          <Empty class="py-6">
            <EmptyHeader>
              <EmptyTitle>Nothing installed</EmptyTitle>
            </EmptyHeader>
          </Empty>
        </li>
      </ItemGroup>
    </Section>
    <LinkedChannels v-if="channelInstalls.length" :key="channelInstalls.map((ext) => ext.id).join(',')" class="mt-4" />

    <InstallationDialog v-model:open="installationOpen" :extension="installation" :packages="store.packages" :scopes="scopes" @saved="reload" />
    <PackageVersionsDialog v-model:open="versionsOpen" :name="versionsOf" />

    <Dialog v-model:open="settingsOpen">
      <DialogContent class="flex min-h-0 max-h-[calc(100dvh-2rem)] flex-col overflow-hidden sm:max-w-2xl" :aria-describedby="''">
        <DialogHeader class="shrink-0"><DialogTitle>Settings for {{ editing?.name }}</DialogTitle></DialogHeader>
        <form id="extension-settings" data-host-dialog-body class="min-h-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain" @submit.prevent="saveSettings">
          <SettingRow v-for="field in schema" :key="field.key" :label="field.label || field.key" :for="`ext-set-${field.key}`" :hint="field.description">
            <ExtensionSettingField
              :id="`ext-set-${field.key}`"
              :spec="field"
              :model-value="values[field.key] ?? ''"
              :has-value="Object.hasOwn(values, field.key)"
              v-model:invalid="invalidSettings[field.key]"
              @update:model-value="(value: string) => (values = { ...values, [field.key]: value })"
            />
          </SettingRow>
          <SettingRow v-if="hasOtherSettings" label="Other settings" for="ext-settings" hint="key=value, one per line. A key ending in _ref takes engine:key.">
            <Textarea id="ext-settings" v-model="other" class="font-mono" rows="3" />
            <p class="mt-1 text-caption text-fg-muted">
              Manage <RouterLink :to="{ path: '/settings/extensions/packages', query: { kind: 'secret-engines' } }" class="underline">secret engines</RouterLink> or <RouterLink to="/settings/credentials" class="underline">credentials</RouterLink>.
            </p>
          </SettingRow>
          <ActionError v-if="saveError" :message="saveError" class="pt-2 text-caption text-danger" />
        </form>
        <DialogFooter class="shrink-0"><Button type="submit" form="extension-settings" :disabled="!!store.busy || hasInvalidSettings || hasMissingRequiredSettings">Save and restart</Button></DialogFooter>
      </DialogContent>
    </Dialog>

    <AlertDialog :open="!!removing" @update:open="(value) => { if (!value) removing = null; }">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Remove {{ removing?.name }}?</AlertDialogTitle>
          <AlertDialogDescription v-if="removePackage">Its process stops and the package is no longer accepted.</AlertDialogDescription>
          <AlertDialogDescription v-else>Its process stops and its configuration is deleted. The package stays accepted.</AlertDialogDescription>
        </AlertDialogHeader>
        <ActionError v-if="store.actionError" :message="store.actionError" class="text-caption text-danger" />
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button variant="destructive" :disabled="!!store.busy" @click="remove">Remove</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
