<script setup lang="ts">
import ActionError from "@/components/ui/action-error/ActionError.vue";
definePage({
  name: "settings-credentials",
  meta: {
    navPath: "/settings",
    settings: true,
    label: "Credentials",
    description: "Sealed credentials extensions and models use.",
    section: "credentials",
  },
});

import { Plus } from "@lucide/vue";
import { computed, onMounted, ref } from "vue";

import PageHeader from "@/base/PageHeader.vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { MoreMenu } from "@/components/ui/more-menu";
import { ReadError } from "@/components/ui/read-error";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SettingRow } from "@/components/ui/setting-row";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { errors } from "@/copy/errors";
import { api, describeError, type Credential, type CredentialField, type ExtensionScope } from "@/lib/api";
import { useRead } from "@/lib/use-read";
import { useOrgStore } from "@/stores/org";

/** Credentials are sealed and never read back: the list says only where each
 * field comes from, and a save replaces every field. */
const { data, error, reload } = useRead(() => api.credentials());
const kinds = useRead(() => api.credentialKinds());
const engines = useRead(() => api.extensions("secret-engines"));
const installs = useRead(() => api.allExtensions());
onMounted(() => {
  void reload();
  void kinds.reload();
  void engines.reload();
  void installs.reload();
});

/** What each field holds, where an engine supplies it rather than a stored value. */
const fieldsText = (credential: Credential): string =>
  Object.entries(credential.fields).map(([field, from]) => (from === "stored" ? field : `${field} ← ${from}`)).join(", ");

/** The installations that bind this credential to one of their slots. */
const usedBy = (credential: Credential): string[] =>
  (installs.data.value ?? [])
    .flatMap((ext) => Object.entries(ext.credentials ?? {}).filter(([, name]) => name === credential.name).map(([slot]) => `${ext.name} (${slot})`));

const columns: DataTableColumn<Credential>[] = [
  { id: "name", label: "Credential", fixed: true, sort: (c) => c.name },
  { id: "kind", label: "Kind", hide: "sm", width: "7rem", sort: (c) => c.kind },
  { id: "scope", label: "Scope", hide: "sm", width: "7rem", sort: (c) => c.scope },
  { id: "fields", label: "Fields", hide: "md", width: "11rem" },
  { id: "used", label: "Used by", hide: "md", width: "11rem" },
];
const scopeLabels: Record<ExtensionScope, string> = { instance: "Instance", org: "Organisation", person: "Person" };
const org = useOrgStore();
onMounted(org.loadOrg);
// Who may own a new credential: the instance when the caller administers it,
// their organisation when they own it, and always themselves.
const scopes = computed<ExtensionScope[]>(() => {
  const out: ExtensionScope[] = [];
  if (org.instanceAdmin) out.push("instance");
  if (org.org?.role === "owner") out.push("org");
  out.push("person");
  return out;
});

interface FieldForm { from: "value" | "engine"; value: string; engine: string; key: string }
const editing = ref(false);
const isNew = ref(true);
const name = ref("");
const kind = ref("");
const scope = ref<ExtensionScope>("instance");
const fields = ref<Record<string, FieldForm>>({});
const kindSpec = computed(() => kinds.data.value?.find((k) => k.kind === kind.value));
const fieldNames = computed(() => [...(kindSpec.value?.required ?? []), ...(kindSpec.value?.optional ?? [])]);
const availableEngines = computed(() => (engines.data.value ?? []).filter((e) => e.scope === "instance" || e.scope === scope.value));
function pickKind(next: unknown): void {
  kind.value = String(next);
  fields.value = Object.fromEntries(fieldNames.value.map((f) => [f, fields.value[f] ?? { from: "value", value: "", engine: "", key: "" }]));
}
function open(cred?: Credential): void {
  isNew.value = !cred;
  actionError.value = "";
  name.value = cred?.name ?? "";
  scope.value = cred?.scope ?? "instance";
  fields.value = {};
  for (const [field, from] of Object.entries(cred?.fields ?? {})) {
    const at = from.indexOf(":");
    fields.value[field] = from === "stored" || at < 0
      ? { from: "value", value: "", engine: "", key: "" }
      : { from: "engine", value: "", engine: from.slice(0, at), key: from.slice(at + 1) };
  }
  pickKind(cred?.kind ?? kinds.data.value?.[0]?.kind ?? "");
  editing.value = true;
}
const optional = (field: string) => kindSpec.value?.optional?.includes(field) ?? false;
const multiline = (field: string) => field.includes("key") || field === "identity";

const busy = ref(false);
const actionError = ref("");
const restarted = ref<string[]>([]);
async function submit(): Promise<void> {
  busy.value = true;
  actionError.value = "";
  const body: Record<string, CredentialField> = {};
  for (const field of fieldNames.value) {
    const f = fields.value[field];
    if (f.from === "engine" && f.engine && f.key) body[field] = { engine: f.engine, key: f.key.trim() };
    else if (f.from === "value" && f.value) body[field] = { value: f.value };
  }
  try {
    restarted.value = (await api.putCredential(name.value.trim(), kind.value, body, scope.value)).restarted ?? [];
    editing.value = false;
  } catch (cause) {
    actionError.value = describeError(cause, errors.common.unknown);
  } finally {
    busy.value = false;
    await reload();
  }
}
</script>

<template>
  <div>
    <PageHeader title="Credentials">
      <Button size="icon-sm" variant="ghost" aria-label="Add credential" title="Add credential" :disabled="!kinds.data.value" @click="open()"><Plus /></Button>
    </PageHeader>
    <p v-if="restarted.length" role="status" class="mb-2 text-caption text-fg-muted">Restarted {{ restarted.join(", ") }}.</p>
    <ReadError v-if="error || kinds.error.value" :message="error || kinds.error.value" retry-label="Retry" @retry="reload(); kinds.reload()" />
    <div v-else-if="!data" role="status" aria-label="Loading credentials" class="space-y-2"><Skeleton class="h-8 w-full" /></div>
    <DataTable v-else :columns="columns" :rows="data" :row-key="(c) => c.name" storage-key="credentials">
      <template #cell-name="{ row }"><span class="font-medium">{{ row.name }}</span></template>
      <template #cell-kind="{ row }"><Badge variant="outline">{{ row.kind }}</Badge></template>
      <template #cell-scope="{ row }"><Badge variant="outline">{{ scopeLabels[row.scope] }}</Badge></template>
      <template #cell-fields="{ row }">
        <span class="font-mono text-caption" :title="fieldsText(row)">{{ fieldsText(row) }}</span>
      </template>
      <template #cell-used="{ row }">
        <span v-if="usedBy(row).length" class="text-caption" :title="usedBy(row).join(', ')">{{ usedBy(row).join(", ") }}</span>
        <span v-else class="text-caption text-fg-subtle">–</span>
      </template>
      <template #actions="{ row }">
        <MoreMenu :label="`${row.name} actions`"><DropdownMenuItem @select="open(row)">Replace…</DropdownMenuItem></MoreMenu>
      </template>
      <template #empty><Empty><EmptyHeader><EmptyTitle>No credentials</EmptyTitle></EmptyHeader></Empty></template>
    </DataTable>

    <Dialog v-model:open="editing">
      <DialogContent class="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>{{ isNew ? "Add credential" : `Replace ${name}` }}</DialogTitle></DialogHeader>
        <form id="credential-form" @submit.prevent="submit">
          <SettingRow v-if="isNew" label="Name" for="cred-name"><Input id="cred-name" v-model="name" pattern="[a-z0-9][a-z0-9-]*" required /></SettingRow>
          <SettingRow label="Kind" for="cred-kind">
            <Select :model-value="kind" @update:model-value="pickKind">
              <SelectTrigger id="cred-kind" class="w-full"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem v-for="k in kinds.data.value ?? []" :key="k.kind" :value="k.kind">{{ k.kind }}</SelectItem></SelectContent>
            </Select>
          </SettingRow>
          <SettingRow label="Scope" for="cred-scope" hint="The person's credential is used first, then the organisation's, then the instance's.">
            <Select v-if="isNew" v-model="scope">
              <SelectTrigger id="cred-scope" class="w-full"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem v-for="value in scopes" :key="value" :value="value">{{ scopeLabels[value] }}</SelectItem></SelectContent>
            </Select>
            <span v-else class="text-label">{{ scopeLabels[scope] }}</span>
          </SettingRow>
          <SettingRow v-for="field in fieldNames" :key="field" :label="field" :for="`cred-${field}`" :hint="optional(field) ? 'Optional' : undefined">
            <div class="space-y-2">
              <ToggleGroup v-if="availableEngines.length" v-model="fields[field].from" type="single" variant="outline" size="sm" :aria-label="`${field} from`">
                <ToggleGroupItem value="value">Value</ToggleGroupItem>
                <ToggleGroupItem value="engine">Secret engine</ToggleGroupItem>
              </ToggleGroup>
              <template v-if="fields[field].from === 'engine'">
                <Select v-model="fields[field].engine">
                  <SelectTrigger class="w-full" :aria-label="`${field} engine`"><SelectValue placeholder="Engine" /></SelectTrigger>
                  <SelectContent><SelectItem v-for="e in availableEngines" :key="e.name" :value="e.name">{{ e.name }}</SelectItem></SelectContent>
                </Select>
                <Input v-model="fields[field].key" :aria-label="`${field} key`" placeholder="Key" class="font-mono" :required="!optional(field)" />
              </template>
              <Textarea v-else-if="multiline(field)" :id="`cred-${field}`" v-model="fields[field].value" class="font-mono" rows="4" :required="!optional(field)" autocomplete="off" />
              <Input v-else :id="`cred-${field}`" v-model="fields[field].value" :type="field === 'username' ? 'text' : 'password'" autocomplete="off" :required="!optional(field)" />
            </div>
          </SettingRow>
          <ActionError v-if="actionError" :message="actionError" class="pt-2 text-caption text-danger" />
        </form>
        <DialogFooter><Button type="submit" form="credential-form" :disabled="busy || !kind">Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
