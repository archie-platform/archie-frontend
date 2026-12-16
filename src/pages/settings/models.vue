<script setup lang="ts">
import ActionError from "@/components/ui/action-error/ActionError.vue";
import { ReadError } from "@/components/ui/read-error";
definePage({
  name: "system-models",
  meta: {
    navPath: "/settings",
    settings: true,
    label: "Models",
    description: "Model aliases, their providers and the organisation's policy.",
    section: "model_aliases",
  },
});

import { computed, onMounted, ref, watch } from "vue";
import { Plus, Trash2 } from "@lucide/vue";

import PageHeader from "@/base/PageHeader.vue";
import ChangedBy from "@/components/ChangedBy.vue";
import { Accordion, AccordionContent, AccordionItem, AccordionTrigger } from "@/components/ui/accordion";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Section } from "@/components/ui/section";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { SettingRow } from "@/components/ui/setting-row";
import { Spinner } from "@/components/ui/spinner";
import { SuggestInput } from "@/components/ui/suggest-input";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { api, describeError, type AgentModel, type ModelCost, type ModelPolicy, type ModelProvider, type ProviderModels } from "@/lib/api";
import { useRead } from "@/lib/use-read";
import { errors } from "@/copy/errors";
import { useSettingsStore } from "@/stores/settings";
import { canCreateProvider, providerInput } from "@/settings/provider-input.ts";

const store = useSettingsStore();
const providers = useRead(() => api.modelProviders());
const models = useRead(() => api.agentModels());
const classes = useRead(() => api.modelClasses());
const credentials = useRead(() => api.credentials());
const policy = useRead(() => api.modelPolicy());
onMounted(() => {
  void providers.reload();
  void models.reload();
  void classes.reload();
  void credentials.reload();
  void policy.reload();
});

const NONE = "__none__";
const providerList = computed(() => [...(providers.data.value ?? [])].sort((a, b) => a.name.localeCompare(b.name)));
const providerById = computed(() => new Map(providerList.value.map((entry) => [entry.id, entry])));
const classList = computed(() => classes.data.value ?? []);
const classNames = computed(() => classList.value.map((entry) => entry.class));
const bearerCredentials = computed(() =>
  (credentials.data.value ?? []).filter((entry) => entry.kind === "bearer" && entry.scope !== "person"),
);

const hasModels = computed(() => models.data.value !== undefined);
const hasProviders = computed(() => providers.data.value !== undefined);
const errorOf = (...reads: { error: { value: string } }[]) => reads.map((read) => read.error.value).find(Boolean) ?? "";
const readsError = computed(() => errorOf(models, providers, classes, credentials, policy));
const saveError = computed(() => store.moduleKinds
  .filter((kind) => kind.startsWith("model"))
  .map(store.pageErrorFor)
  .find(Boolean));

const error = ref("");
async function run(act: () => Promise<void>): Promise<boolean> {
  error.value = "";
  try {
    await act();
    return true;
  } catch (cause) {
    error.value = describeError(cause, errors.common.unknown);
    return false;
  }
}

// Aliases: which provider and model each name resolves to.
interface AliasForm {
  provider_id: string;
  model: string;
}
const addedAliases = ref<string[]>([]);
const formOf = (model?: AgentModel): AliasForm => ({ provider_id: model?.provider_id ?? "", model: model?.model ?? "" });
const aliasPrefix = "model-alias/";
const aliasKind = (alias: string) => `${aliasPrefix}${alias}`;
const storedAlias = (alias: string) => store.moduleSaved(aliasKind(alias)) as AliasForm | undefined;
function trackAlias(alias: string, model?: AgentModel): void {
  store.trackModuleSetting(aliasKind(alias), {
    title: `Model alias: ${alias}`,
    saved: formOf(model),
    read: async () => formOf((await api.agentModels())[alias]),
    write: async (value) => formOf(await api.putAgentModel(alias === "default" ? "" : alias, value)),
    validate: (value) => [
      ...(!value.provider_id ? [{ path: "provider_id", label: "Provider", message: "Select a provider." }] : []),
      ...(!value.model.trim() ? [{ path: "model", label: "Model", message: "Enter a model." }] : []),
    ],
  });
}
const trackedAliases = computed(() => store.moduleKinds
  .filter((kind) => kind.startsWith(aliasPrefix)).map((kind) => kind.slice(aliasPrefix.length)));
watch(models.data, (rows) => {
  if (!rows) return;
  for (const alias of new Set(["default", ...Object.keys(rows), ...trackedAliases.value])) trackAlias(alias, rows[alias]);
});
const aliases = computed(() => [...new Set(["default", ...addedAliases.value,
  ...trackedAliases.value.filter((alias) => storedAlias(alias)?.model || store.changesFor(aliasKind(alias)).length),
])]);
const aliasField = (alias: string) => (store.draftValue(aliasKind(alias)) as AliasForm | undefined) ?? formOf();
function editAlias(alias: string, field: keyof AliasForm, value: string): void {
  if (!hasModels.value || aliasBusy.value) return;
  store.setDraftValue(aliasKind(alias), { ...aliasField(alias), [field]: value });
}
const aliasBusy = ref("");
const aliasError = ref<Record<string, string>>({});
const tested = ref<Record<string, string>>({});
async function aliasRun(alias: string, act: () => Promise<void>): Promise<void> {
  aliasBusy.value = alias;
  aliasError.value = { ...aliasError.value, [alias]: "" };
  try {
    await act();
  } catch (cause) {
    aliasError.value = { ...aliasError.value, [alias]: describeError(cause, errors.common.unknown) };
  } finally {
    aliasBusy.value = "";
  }
}
const testAlias = (alias: string) =>
  aliasRun(alias, async () => {
    const field = aliasField(alias);
    const answer = await api.testAgentModel({ provider_id: field.provider_id, model: field.model });
    tested.value = { ...tested.value, [alias]: `${answer.model} answered “${answer.answer.trim()}”` };
  });
const removeAlias = (alias: string) =>
  aliasRun(alias, async () => {
    if (storedAlias(alias)?.model) await api.deleteAgentModel(alias === "default" ? "" : alias);
    addedAliases.value = addedAliases.value.filter((name) => name !== alias);
    store.forgetModuleSetting(aliasKind(alias));
    await models.reload();
  });
const addingAlias = ref(false);
const newAlias = ref("");
const canAddAlias = computed(() => {
  const name = newAlias.value.trim();
  return hasModels.value && !!name && !aliases.value.includes(name);
});
function addAlias(): void {
  const name = newAlias.value.trim();
  if (!canAddAlias.value) return;
  trackAlias(name);
  addedAliases.value = [...addedAliases.value, name];
  newAlias.value = "";
  addingAlias.value = false;
}

// Providers: the endpoints aliases call.
interface ProviderForm {
  name: string;
  class: string;
  base_url: string;
  api_key_credential: string;
}
const providerKind = (id: string) => `model-provider/${id}`;
const providerForm = (provider: ModelProvider): ProviderForm => ({
  name: provider.name,
  class: provider.class,
  base_url: provider.base_url ?? "",
  api_key_credential: provider.api_key_credential_id ?? "",
});
function trackProvider(provider: ModelProvider): void {
  const { id } = provider;
  store.trackModuleSetting(providerKind(id), {
    title: (saved) => `Model provider: ${saved.name}`,
    saved: providerForm(provider),
    read: async () => {
      const current = (await api.modelProviders()).find((row) => row.id === id);
      if (!current) throw new Error("This provider was removed. Discard its draft.");
      return providerForm(current);
    },
    write: async (field) => providerForm(await api.putModelProvider(id, providerInput({
      name: field.name,
      class: field.class,
      base_url: field.base_url,
      api_key_credential_id: field.api_key_credential || undefined,
    }))),
    validate: (field) => !field.name.trim() ? [{ path: "name", label: "Name", message: "Enter a name." }] : [],
  });
}
watch(providers.data, (rows) => {
  for (const provider of rows ?? []) trackProvider(provider);
});
const providerField = (id: string) => (store.draftValue(providerKind(id)) as ProviderForm | undefined) ?? providerForm(providerById.value.get(id)!);
const storedProviderName = (provider: ModelProvider) => (store.moduleSaved(providerKind(provider.id)) as ProviderForm | undefined)?.name ?? provider.name;
function editProvider(id: string, field: keyof ProviderForm, value: string): void {
  if (providerBusy.value) return;
  store.setDraftValue(providerKind(id), { ...providerField(id), [field]: value });
}
function credentialLabel(id: string): string {
  const key = providerField(id).api_key_credential;
  if (!key) return "No key";
  const found = bearerCredentials.value.find((entry) => entry.id === key);
  if (found) return found.name;
  const saved = providerById.value.get(id);
  if (saved?.api_key_credential_id === key && saved.api_key_credential) return saved.api_key_credential;
  return "Missing credential";
}
function hasUnknownCredential(id: string): boolean {
  const key = providerField(id).api_key_credential;
  return !!key && !bearerCredentials.value.some((entry) => entry.id === key);
}
const providerBusy = ref("");
const removeProvider = async (id: string): Promise<void> => {
  providerBusy.value = id;
  try {
    await run(async () => {
      await api.deleteModelProvider(id);
      await providers.reload();
      store.forgetModuleSetting(providerKind(id));
    });
  } finally {
    providerBusy.value = "";
  }
};
const addingProvider = ref(false);
const newProvider = ref("");
const newClass = ref("");
const newProviderBaseURL = ref("");
const newProviderDefaultBaseURL = computed(() => classList.value.find((entry) => entry.class === newClass.value)?.default_base_url ?? "");
const canAddProvider = computed(() => canCreateProvider(newProvider.value, newClass.value, newProviderBaseURL.value, newProviderDefaultBaseURL.value));
watch(
  classNames,
  (names) => {
    if (!newClass.value) newClass.value = names[0] ?? "";
  },
  { immediate: true },
);
function addProvider(): void {
  const name = newProvider.value.trim();
  const classId = newClass.value || classNames.value[0];
  if (!classId || !canCreateProvider(name, classId, newProviderBaseURL.value, newProviderDefaultBaseURL.value)) return;
  void run(async () => {
    await api.createModelProvider(providerInput({ name, class: classId, base_url: newProviderBaseURL.value }));
    await providers.reload();
    newProvider.value = "";
    newProviderBaseURL.value = "";
    addingProvider.value = false;
  });
}

// The models found for each provider: the catalogue's, plus the provider's own
// list. A provider's list follows its class, base URL and credential, so a
// saved change to any of them reads it again.
const found = ref<Record<string, ProviderModels>>({});
const foundFailed = ref<Record<string, string>>({});
const listedFor = new Map<string, string>();
const savedProviderForm = (id: string) => {
  const saved = store.moduleSaved(providerKind(id)) as ProviderForm | undefined;
  return saved ?? providerForm(providerById.value.get(id)!);
};
const listingKey = (id: string) => {
  if (!id || !providerById.value.get(id)) return "";
  const form = savedProviderForm(id);
  return [form.class, form.base_url, form.api_key_credential].join("\u0000");
};
async function loadFound(id: string): Promise<void> {
  const key = listingKey(id);
  if (!key || listedFor.get(id) === key) return;
  listedFor.set(id, key);
  try {
    const read = await api.modelProviderModels(id);
    found.value = { ...found.value, [id]: read };
    foundFailed.value = { ...foundFailed.value, [id]: "" };
  } catch (cause) {
    listedFor.delete(id);
    foundFailed.value = { ...foundFailed.value, [id]: describeError(cause, errors.common.unknown) };
  }
}
watch(
  () => aliases.value.map((alias) => {
    const id = aliasField(alias).provider_id;
    return `${id}\u0000${listingKey(id)}`;
  }),
  () => aliases.value.forEach((alias) => void loadFound(aliasField(alias).provider_id)),
  { immediate: true },
);
const modelIds = (alias: string) => (found.value[aliasField(alias).provider_id]?.models ?? []).map((entry) => entry.id);
const tokens = (count?: number) => (count ? `${count >= 1_000_000 ? `${Number((count / 1_000_000).toFixed(1))}M` : `${Math.round(count / 1000)}k`} ctx` : "");
const price = (cost?: ModelCost) => (cost ? `$${cost.input ?? 0}/$${cost.output ?? 0}` : "");
function describeModel(alias: string, id: string): string {
  const entry = found.value[aliasField(alias).provider_id]?.models?.find((model) => model.id === id);
  if (!entry) return "";
  return [
    entry.name && entry.name !== entry.id ? entry.name : "",
    tokens(entry.context_window),
    price(entry.cost),
  ].filter(Boolean).join(" · ");
}
const foundError = (alias: string) => {
  const id = aliasField(alias).provider_id;
  return found.value[id]?.error || foundFailed.value[id] || "";
};

// Policy: which aliases workflows and chat may name. Empty means any.
const POLICY = "models-policy";
const policyForm = (current: ModelPolicy) => ({
  workflows: current.workflow_aliases?.join(", ") ?? "",
  chat: current.chat_aliases?.join(", ") ?? "",
});
function aliasList(text: string): string[] | null {
  const list = text.split(",").map((alias) => alias.trim()).filter(Boolean);
  return list.length ? list : null;
}
const policyChanged = ref<{ at?: string; by?: string }>({});
watch(policy.data, (current) => {
  if (!current) return;
  policyChanged.value = { at: current.updated_at, by: current.updated_by };
  store.trackModuleSetting(POLICY, {
    title: "Model policy",
    saved: policyForm(current),
    read: async () => policyForm(await api.modelPolicy()),
    write: async ({ workflows, chat }) => {
      const written = await api.putModelPolicy({ workflow_aliases: aliasList(workflows), chat_aliases: aliasList(chat) });
      policyChanged.value = { at: written.updated_at, by: written.updated_by };
      return policyForm(written);
    },
  });
});
const policyFields = computed(() => (store.draftValue(POLICY) as ReturnType<typeof policyForm> | undefined));
function editPolicy(field: keyof ReturnType<typeof policyForm>, value: string): void {
  if (policyFields.value) store.setDraftValue(POLICY, { ...policyFields.value, [field]: value });
}
// No alias named is the policy's "any", so it is an option of its own rather
// than an empty field. No alias name is empty, so it cannot collide with one.
const ANY_ALIAS = "";
const policyList = (text: string) => aliasList(text) ?? [];
const policySelection = (text: string) => (policyList(text).length ? policyList(text) : [ANY_ALIAS]);
// An alias the policy names but the server no longer lists stays visible, so
// choosing another alias does not drop it unwatched.
const policyChoices = (text: string) => [...new Set([...aliases.value, ...policyList(text)])];
function choosePolicyAliases(field: keyof ReturnType<typeof policyForm>, values: unknown): void {
  const chosen = (Array.isArray(values) ? values.map(String) : []).filter((value) => value !== ANY_ALIAS);
  editPolicy(field, chosen.join(", "));
}
</script>

<template>
  <div>
    <PageHeader title="Models" />

    <ReadError v-if="readsError" :message="readsError" class="mb-4" />
    <ActionError v-if="error || saveError" :message="error || saveError || ''" class="mb-4" />

    <p v-if="!hasModels && !models.error.value" class="flex items-center gap-2 text-label text-fg-muted" role="status"><Spinner />Loading models…</p>

    <Section v-else-if="hasModels" title="Aliases">
      <template #action>
        <Button size="sm" variant="outline" :disabled="!hasModels" @click="addingAlias = true"><Plus data-icon="inline-start" />Add alias</Button>
      </template>
      <p v-if="!storedAlias('default')?.model" class="pb-1 text-caption text-warn" role="alert">Set the default alias.</p>
      <div v-for="alias in aliases" :key="alias" class="border-b border-border py-3 first:pt-0 last:border-0 last:pb-0">
        <div class="mb-2 flex flex-wrap items-center gap-2">
          <h3 class="font-mono text-label font-medium">{{ alias }}</h3>
          <div class="ml-auto flex items-center gap-1">
            <Button variant="outline" size="sm" :disabled="store.savingDrafts || !!aliasBusy || !aliasField(alias).provider_id || !aliasField(alias).model" @click="testAlias(alias)">Test</Button>
            <Button v-if="alias !== 'default' || storedAlias(alias)?.model" variant="ghost" size="sm" class="text-danger" :aria-label="`Remove alias ${alias}`" :title="`Remove alias ${alias}`" :disabled="store.savingDrafts || !!aliasBusy || (!!storedAlias(alias)?.model && store.changesFor(aliasKind(alias)).length > 0)" @click="removeAlias(alias)"><Trash2 data-icon="inline-start" /><span class="max-sm:sr-only">Remove</span></Button>
          </div>
        </div>
        <FieldGroup class="grid gap-2 sm:grid-cols-2">
          <Field>
            <FieldLabel :for="`provider-${alias}`">Provider</FieldLabel>
            <Select :model-value="aliasField(alias).provider_id" :disabled="store.savingDrafts || !!aliasBusy" @update:model-value="(value) => editAlias(alias, 'provider_id', String(value ?? ''))">
              <SelectTrigger :id="`provider-${alias}`" class="w-full font-mono" :aria-label="`${alias} provider`"><SelectValue placeholder="Provider" /></SelectTrigger>
              <SelectContent>
                <SelectItem v-for="provider in providerList" :key="provider.id" :value="provider.id">{{ storedProviderName(provider) }}</SelectItem>
              </SelectContent>
            </Select>
          </Field>
          <Field>
            <FieldLabel :for="`model-${alias}`">Model</FieldLabel>
            <SuggestInput
              :id="`model-${alias}`"
              :model-value="aliasField(alias).model"
              :options="modelIds(alias)"
              :describe="(id: string) => describeModel(alias, id)"
              :disabled="store.savingDrafts || !!aliasBusy"
              class="w-full font-mono"
              placeholder="Model"
              :aria-label="`${alias} model`"
              @update:model-value="(value) => editAlias(alias, 'model', String(value))"
            />
          </Field>
        </FieldGroup>
        <p v-if="tested[alias]" role="status" class="pt-1.5 text-caption text-ok">{{ tested[alias] }}</p>
        <p v-if="foundError(alias)" role="alert" class="pt-1.5 text-caption text-warn">{{ foundError(alias) }}</p>
        <ActionError v-if="aliasError[alias]" :message="aliasError[alias]" class="pt-1.5 text-caption text-danger" />
      </div>
    </Section>

    <Section v-if="hasProviders" title="Providers">
      <template #action>
        <Button size="sm" variant="outline" :disabled="!classNames.length" @click="addingProvider = true"><Plus data-icon="inline-start" />Add provider</Button>
      </template>
      <Accordion type="multiple">
        <AccordionItem v-for="provider in providerList" :key="provider.id" :value="provider.id">
          <AccordionTrigger class="min-h-9 items-center py-0 hover:no-underline">
            <span class="flex min-w-0 flex-1 flex-wrap items-center gap-2">
              <span class="font-mono text-label font-medium">{{ storedProviderName(provider) }}</span>
              <Badge variant="outline">{{ providerField(provider.id).class }}</Badge>
              <span class="text-caption text-fg-muted">{{ credentialLabel(provider.id) }}</span>
            </span>
          </AccordionTrigger>
          <AccordionContent>
            <SettingRow label="Name" :for="`prov-${provider.id}-name`">
              <Input :id="`prov-${provider.id}-name`" :model-value="providerField(provider.id).name" :disabled="store.savingDrafts || !!providerBusy" @update:model-value="(value) => editProvider(provider.id, 'name', String(value))" />
            </SettingRow>
            <SettingRow label="Class" :for="`prov-${provider.id}-class`" hint="Sets how the provider is called and whether its models are listed.">
              <Select :model-value="providerField(provider.id).class" :disabled="store.savingDrafts || !!providerBusy" @update:model-value="(value) => editProvider(provider.id, 'class', String(value ?? ''))">
                <SelectTrigger :id="`prov-${provider.id}-class`" class="w-56 font-mono" :aria-label="`Class for ${storedProviderName(provider)}`"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem v-for="classId in classNames" :key="classId" :value="classId">{{ classId }}</SelectItem></SelectContent>
              </Select>
            </SettingRow>
            <SettingRow label="Base URL" :for="`prov-${provider.id}-url`">
              <Input :id="`prov-${provider.id}-url`" :model-value="providerField(provider.id).base_url" class="font-mono" :placeholder="classList.find((entry) => entry.class === providerField(provider.id).class)?.default_base_url || 'Class default'" :disabled="store.savingDrafts || !!providerBusy" @update:model-value="(value) => editProvider(provider.id, 'base_url', String(value))" />
            </SettingRow>
            <SettingRow label="API key" :for="`prov-${provider.id}-key`">
              <Select :model-value="providerField(provider.id).api_key_credential || NONE" :disabled="store.savingDrafts || !!providerBusy" @update:model-value="(value) => editProvider(provider.id, 'api_key_credential', value === NONE ? '' : String(value ?? ''))">
                <SelectTrigger :id="`prov-${provider.id}-key`" class="w-64" :aria-label="`API key for ${storedProviderName(provider)}`"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem :value="NONE">No key</SelectItem>
                  <SelectItem v-if="hasUnknownCredential(provider.id)" :value="providerField(provider.id).api_key_credential" disabled>{{ credentialLabel(provider.id) }}</SelectItem>
                  <SelectItem v-for="credential in bearerCredentials" :key="credential.id" :value="credential.id">{{ credential.name }}</SelectItem>
                </SelectContent>
              </Select>
            </SettingRow>
            <div class="flex justify-end border-t border-border pt-3">
              <Button variant="ghost" size="sm" class="text-danger" :disabled="store.savingDrafts || !!providerBusy || store.changesFor(providerKind(provider.id)).length > 0" @click="removeProvider(provider.id)"><Trash2 data-icon="inline-start" />Remove</Button>
            </div>
          </AccordionContent>
        </AccordionItem>
      </Accordion>
    </Section>

    <Section v-if="policyFields" title="Policy">
      <SettingRow label="Workflows">
        <ToggleGroup
          type="multiple"
          variant="outline"
          class="max-w-full flex-wrap"
          aria-label="Workflows"
          :model-value="policySelection(policyFields.workflows)"
          :disabled="store.savingDrafts"
          @update:model-value="(values) => choosePolicyAliases('workflows', values)"
        >
          <ToggleGroupItem :value="ANY_ALIAS">Any alias</ToggleGroupItem>
          <ToggleGroupItem v-for="alias in policyChoices(policyFields.workflows)" :key="alias" :value="alias">{{ alias }}</ToggleGroupItem>
        </ToggleGroup>
      </SettingRow>
      <SettingRow label="Chat">
        <ToggleGroup
          type="multiple"
          variant="outline"
          class="max-w-full flex-wrap"
          aria-label="Chat"
          :model-value="policySelection(policyFields.chat)"
          :disabled="store.savingDrafts"
          @update:model-value="(values) => choosePolicyAliases('chat', values)"
        >
          <ToggleGroupItem :value="ANY_ALIAS">Any alias</ToggleGroupItem>
          <ToggleGroupItem v-for="alias in policyChoices(policyFields.chat)" :key="alias" :value="alias">{{ alias }}</ToggleGroupItem>
        </ToggleGroup>
      </SettingRow>
      <ChangedBy :at="policyChanged.at" :by="policyChanged.by" class="mt-2" />
    </Section>

    <Dialog v-model:open="addingAlias">
      <DialogContent class="sm:max-w-md">
        <DialogHeader><DialogTitle>Add alias</DialogTitle></DialogHeader>
        <form id="alias-form" @submit.prevent="addAlias">
          <SettingRow label="Name" for="alias-name" hint="The name workflows and chat use.">
            <Input id="alias-name" v-model="newAlias" class="font-mono" placeholder="alias" required />
          </SettingRow>
        </form>
        <DialogFooter><Button type="submit" form="alias-form" :disabled="!canAddAlias">Add</Button></DialogFooter>
      </DialogContent>
    </Dialog>

    <Dialog v-model:open="addingProvider">
      <DialogContent class="sm:max-w-lg">
        <DialogHeader><DialogTitle>Add provider</DialogTitle></DialogHeader>
        <form id="provider-form" @submit.prevent="addProvider">
          <SettingRow label="Name" for="new-provider-name">
            <Input id="new-provider-name" v-model="newProvider" class="font-mono" placeholder="provider" required />
          </SettingRow>
          <SettingRow label="Class" for="new-provider-class">
            <Select v-model="newClass">
              <SelectTrigger id="new-provider-class" class="w-56 font-mono"><SelectValue placeholder="Class" /></SelectTrigger>
              <SelectContent><SelectItem v-for="classId in classNames" :key="classId" :value="classId">{{ classId }}</SelectItem></SelectContent>
            </Select>
          </SettingRow>
          <SettingRow label="Base URL" for="new-provider-url" hint="Leave empty to use the class's default URL.">
            <Input id="new-provider-url" v-model="newProviderBaseURL" class="font-mono" :placeholder="newProviderDefaultBaseURL || 'Class default'" />
          </SettingRow>
        </form>
        <DialogFooter><Button type="submit" form="provider-form" :disabled="!canAddProvider">Add</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
