<script setup lang="ts">
import ActionError from "@/components/ui/action-error/ActionError.vue";
import { Plus } from "@lucide/vue";
import { computed, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";

import CodeView from "@/base/CodeView.vue";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenuItem, DropdownMenuSeparator } from "@/components/ui/dropdown-menu";
import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Field, FieldGroup, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { MoreMenu } from "@/components/ui/more-menu";
import { ReadError } from "@/components/ui/read-error";
import { Section } from "@/components/ui/section";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SettingRow } from "@/components/ui/setting-row";
import { Skeleton } from "@/components/ui/skeleton";
import { errors } from "@/copy/errors";
import { api, describeError, type EventSource_, type SourceIssued, type SourceScope, type SourceVerification } from "@/lib/api";
import { scopeLabel } from "@/lib/scope";
import { useRead } from "@/lib/use-read";
import { signingKind, signingLabel } from "@/sources/source-signing";
import { useLiveResource } from "@/stores/session";

const { data, error, reload } = useRead(() => api.eventSources());
const connectors = useRead(() => api.extensions("connectors"));
useLiveResource(null, () => void reload());
onMounted(() => {
  void reload();
  void connectors.reload();
});

const columns: DataTableColumn<EventSource_>[] = [
  { id: "label", label: "Source", fixed: true, sort: (s) => s.label },
  { id: "connector", label: "Connector", hide: "sm", width: "12rem", sort: (s) => s.connector },
  { id: "scope", label: "Scope", hide: "sm", width: "9rem", sort: (s) => s.scope },
  { id: "verification", label: "Verification", hide: "sm", width: "14rem" },
  { id: "key", label: "Grouped by", hide: "md", width: "16rem" },
];

const webhook = ref<(Omit<SourceIssued, "id"> & { github: boolean }) | null>(null);
const credentialPending = computed(() => !!(webhook.value?.token || webhook.value?.secret));
function isGithub(connector: string): boolean {
  return connectors.data.value?.some((c) => c.name === connector && c.package === "github") ?? false;
}
const busy = ref(false);
const actionError = ref("");
async function save(write: () => Promise<unknown>): Promise<boolean> {
  if (busy.value) return false;
  if (credentialPending.value) {
    actionError.value = "Copy the webhook credential and select Done first.";
    return false;
  }
  busy.value = true;
  actionError.value = "";
  try {
    await write();
    await reload();
    return true;
  } catch (cause) {
    actionError.value = describeError(cause, errors.common.unknown);
    return false;
  } finally {
    busy.value = false;
  }
}

async function put(connector: string, verification?: SourceVerification, existing?: EventSource_ | null, label = "", scope?: SourceScope): Promise<boolean> {
  return save(async () => {
    const result = existing
      ? await api.updateEventSource(existing.id, connector, verification)
      : await api.createEventSource({ label, connector, scope, ...verification });
    webhook.value = { ...result, url: new URL(result.url, window.location.origin).toString(), github: isGithub(connector) };
  });
}

function showWebhook(source: EventSource_, secret?: string): void {
  webhook.value = { url: new URL(source.url, window.location.origin).toString(), secret, github: isGithub(source.connector) };
}

function saveSigning(write: () => Promise<EventSource_>): Promise<boolean> {
  return save(async () => {
    const result = await write();
    if (result.secret) showWebhook(result, result.secret);
  });
}

const toggleCapture = (source: EventSource_) => save(() => api.sourceCapture(source.id, !source.capture));
const rotateSecret = (source: EventSource_) => saveSigning(() => api.sourceSecret(source.id));
const setSigning = (source: EventSource_, signed: boolean) => saveSigning(() => api.sourceSigning(source.id, signed));
const approveUnsigned = (source: EventSource_) => saveSigning(() => api.sourceApproveUnsigned(source.id));

const adding = ref(false);
const editing = ref<EventSource_ | null>(null);
const blank = { label: "", connector: "", scope: "org" as SourceScope, verification: "default" as SourceVerification["verification"] | "default", hmac_header: "", hmac_prefix: "", hmac_secret: "" };
const draft = ref({ ...blank });
async function add(): Promise<void> {
  const { label, connector, ...verification } = draft.value;
  // Saving an unchanged token source must not rotate its token.
  const keepsToken = editing.value?.verification === "token" && verification.verification === "token";
  const settings = verification.verification === "default" || keepsToken ? undefined : { ...verification, verification: verification.verification };
  if (await put(connector, settings, editing.value, label.trim(), editing.value ? undefined : draft.value.scope)) {
    adding.value = false;
    editing.value = null;
    draft.value = { ...blank };
  }
}
const addDisabled = computed(() => busy.value || !draft.value.label.trim() || !draft.value.connector
  || (draft.value.verification === "hmac" && !draft.value.hmac_header));
function openAdd(): void {
  editing.value = null;
  draft.value = { ...blank };
  adding.value = true;
  actionError.value = "";
}
function openEdit(source: EventSource_): void {
  editing.value = source;
  draft.value = {
    label: source.label, connector: source.connector, scope: source.scope, verification: source.verification,
    hmac_header: source.hmac_header ?? "", hmac_prefix: source.hmac_prefix ?? "", hmac_secret: "",
  };
  adding.value = true;
  actionError.value = "";
}
// The page's header button opens this list's dialog.
defineExpose({ openAdd });

const sourceFields = {
  label: { label: "Source name", required: true, write: api.sourceLabel },
  delivery_header: { label: "Delivery ID header", required: false, write: api.sourceDeliveryHeader },
  key_fields: {
    label: "Group by", required: false,
    write: (id: string, value: string) => api.putSourceKeyFields(id, value.split(",").map((path) => path.trim()).filter(Boolean)),
  },
};
const fieldEdit = ref<{ source: EventSource_; key: keyof typeof sourceFields; value: string } | null>(null);
function openField(source: EventSource_, key: keyof typeof sourceFields): void {
  const value = key === "key_fields" ? (source.key_fields ?? []).join(", ") : source[key] ?? "";
  fieldEdit.value = { source, key, value };
  actionError.value = "";
}
async function saveField(): Promise<void> {
  const edit = fieldEdit.value;
  if (edit && await save(() => sourceFields[edit.key].write(edit.source.id, edit.value.trim()))) fieldEdit.value = null;
}

const pendingDelete = ref<EventSource_ | null>(null);
function deleteSource(): void {
  const source = pendingDelete.value;
  pendingDelete.value = null;
  if (source) void save(() => api.sourceDelete(source.id));
}
const declaredWebhook = computed(() => connectors.data.value?.find((c) => c.name === draft.value.connector)?.capabilities?.webhook);
const connectorNames = computed(() => (connectors.data.value ?? []).map((c) => c.name));
const connectorPlaceholder = computed(() => {
  if (connectorNames.value.length) return "Select a connector";
  if (connectors.loading.value) return "Loading connectors…";
  if (connectors.error.value) return "Connectors unavailable";
  return "No connectors installed";
});
</script>

<template>
  <div>
    <Section v-if="webhook" title="Webhook" :description="webhook.token || webhook.secret ? 'Copy the credential now. It won\'t be shown again.' : undefined">
      <p v-if="webhook.github" class="text-caption">In GitHub, set Payload URL and Secret to these values, select <span class="font-mono">application/json</span> and subscribe to Issues events.</p>
      <SettingRow :label="webhook.github ? 'Payload URL' : 'URL'"><CodeView :code="webhook.url" /></SettingRow>
      <SettingRow v-if="webhook.token" label="Bearer token"><CodeView :code="webhook.token" /></SettingRow>
      <SettingRow v-if="webhook.secret" label="Signing secret"><CodeView :code="webhook.secret" /></SettingRow>
      <div class="flex justify-end"><Button size="sm" variant="outline" @click="webhook = null">Done</Button></div>
    </Section>
    <ActionError v-if="actionError && !adding && !fieldEdit" :message="actionError" class="mb-2 text-caption text-danger" />
    <ReadError v-if="error" :message="error" retry-label="Retry" @retry="reload" />
    <div v-else-if="!data" role="status" aria-label="Loading sources" class="space-y-2"><Skeleton class="h-8 w-full" /></div>
    <Empty v-else-if="!data.length">
      <EmptyHeader><EmptyTitle>No sources</EmptyTitle></EmptyHeader>
      <EmptyContent>
        <Button size="sm" @click="openAdd"><Plus data-icon="inline-start" />New source</Button>
      </EmptyContent>
    </Empty>
    <template v-else>
      <DataTable :columns="columns" :rows="data" :row-key="(s) => s.id" storage-key="sources">
        <template #cell-label="{ row }"><span class="font-medium">{{ row.label }}</span><span class="block text-caption text-fg-muted sm:hidden">{{ row.connector }}</span></template>
        <template #cell-connector="{ row }">{{ row.connector }}</template>
        <template #cell-scope="{ row }"><Badge variant="outline">{{ scopeLabel(row.scope) }}</Badge></template>
        <template #cell-verification="{ row }">
          <Badge :variant="signingKind(row.signing)">{{ row.verification === "hmac" ? `HMAC (${row.hmac_header})` : signingLabel(row.signing) }}</Badge>
        </template>
        <template #cell-key="{ row }"><span class="font-mono text-caption">{{ (row.key_fields ?? []).join(", ") || "Connector default" }}</span></template>
        <template #actions="{ row }">
          <MoreMenu :label="`${row.label} actions`">
            <DropdownMenuItem :disabled="!!(webhook?.token || webhook?.secret)" @select="showWebhook(row)">Webhook URL</DropdownMenuItem>
            <DropdownMenuItem @select="openEdit(row)">Edit connector and verification…</DropdownMenuItem>
            <DropdownMenuItem @select="openField(row, 'label')">Rename…</DropdownMenuItem>
            <DropdownMenuItem @select="openField(row, 'delivery_header')">Set delivery ID header…</DropdownMenuItem>
            <DropdownMenuItem @select="openField(row, 'key_fields')">Group by…</DropdownMenuItem>
            <DropdownMenuItem :disabled="busy" @select="toggleCapture(row)">{{ row.capture ? "Stop keeping payloads" : "Keep payloads" }}</DropdownMenuItem>
            <DropdownMenuItem v-if="row.verification === 'token'" :disabled="busy" @select="put(row.connector, { verification: 'token' }, row)">Rotate token</DropdownMenuItem>
            <DropdownMenuItem v-if="row.signing === 'signed'" :disabled="busy" @select="rotateSecret(row)">Rotate signing secret</DropdownMenuItem>
            <DropdownMenuItem v-if="row.signing === 'signed'" :disabled="busy" @select="setSigning(row, false)">Request unsigned deliveries</DropdownMenuItem>
            <DropdownMenuItem v-if="row.signing === 'unsigned_pending_approval'" :disabled="busy" @select="approveUnsigned(row)">Approve unsigned deliveries</DropdownMenuItem>
            <DropdownMenuItem v-if="row.verification === 'none' && row.hmac_header" :disabled="busy" @select="setSigning(row, true)">Require signing</DropdownMenuItem>
            <DropdownMenuSeparator />
            <DropdownMenuItem variant="destructive" :disabled="busy" @select="pendingDelete = row">Delete source…</DropdownMenuItem>
          </MoreMenu>
        </template>
      </DataTable>
    </template>

    <Dialog v-model:open="adding">
      <DialogContent class="top-[50dvh] left-[50dvw] max-w-[calc(100dvw-2rem)]">
        <DialogHeader><DialogTitle>{{ editing ? `Edit ${editing.label}` : "Add source" }}</DialogTitle></DialogHeader>
        <form id="add-source" @submit.prevent="add">
          <FieldGroup class="grid grid-cols-[7.5rem_minmax(0,1fr)] gap-2 [&>[data-slot=field]]:col-span-2 [&>[data-slot=field]]:grid [&>[data-slot=field]]:grid-cols-subgrid [&>[data-slot=field]]:items-center">
            <Field :data-disabled="!!editing">
              <FieldLabel for="source-name">Source name</FieldLabel>
              <Input id="source-name" v-model="draft.label" :disabled="!!editing" required />
            </Field>
            <Field v-if="editing">
              <FieldLabel for="source-scope">Scope</FieldLabel>
              <Input id="source-scope" :model-value="scopeLabel(editing.scope)" readonly />
            </Field>
            <Field v-else>
              <FieldLabel for="source-scope">Scope</FieldLabel>
              <Select v-model="draft.scope" required>
                <SelectTrigger id="source-scope" class="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem value="org">{{ scopeLabel("org") }}</SelectItem>
                    <SelectItem value="person">{{ scopeLabel("person") }}</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
            <Field>
              <FieldLabel for="source-connector">Connector</FieldLabel>
              <Select v-model="draft.connector" :disabled="!connectorNames.length" required>
                <SelectTrigger id="source-connector" class="w-full">
                  <SelectValue :placeholder="connectorPlaceholder" />
                </SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem v-for="name in connectorNames" :key="name" :value="name">{{ name }}</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
            <p v-if="!connectorNames.length && !connectors.loading.value && !connectors.error.value" class="col-span-2 text-caption text-fg-muted">
              <RouterLink class="underline" :to="{ path: '/settings/extensions/marketplace', query: { kind: 'connectors' } }">Install a connector</RouterLink> before adding a source.
            </p>
            <Field>
              <FieldLabel for="source-verification">Verification</FieldLabel>
              <Select v-model="draft.verification">
                <SelectTrigger id="source-verification" class="w-full"><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectGroup>
                    <SelectItem v-if="!editing" value="default">Connector default</SelectItem>
                    <SelectItem value="token">Bearer token</SelectItem>
                    <SelectItem value="hmac">HMAC signature</SelectItem>
                    <SelectItem value="none">None</SelectItem>
                  </SelectGroup>
                </SelectContent>
              </Select>
            </Field>
            <template v-if="draft.verification === 'default' && declaredWebhook">
              <Field>
                <FieldLabel for="declared-scheme">Scheme</FieldLabel>
                <Input id="declared-scheme" :model-value="declaredWebhook.scheme" readonly />
              </Field>
              <Field>
                <FieldLabel for="declared-header">{{ declaredWebhook.scheme === 'bearer' ? 'Header' : 'Signature header' }}</FieldLabel>
                <Input id="declared-header" :model-value="declaredWebhook.header" readonly />
              </Field>
              <Field v-if="declaredWebhook.prefix">
                <FieldLabel for="declared-prefix">Signature prefix</FieldLabel>
                <Input id="declared-prefix" :model-value="declaredWebhook.prefix" readonly />
              </Field>
            </template>
            <template v-if="draft.verification === 'hmac'">
              <Field>
                <FieldLabel for="source-signature-header">Signature header</FieldLabel>
                <Input id="source-signature-header" v-model="draft.hmac_header" placeholder="X-Hub-Signature-256" required />
              </Field>
              <Field>
                <FieldLabel for="source-signature-prefix">Signature prefix (optional)</FieldLabel>
                <Input id="source-signature-prefix" v-model="draft.hmac_prefix" placeholder="sha256=" />
              </Field>
              <Field>
                <FieldLabel for="source-signing-secret">Signing secret (optional)</FieldLabel>
                <Input id="source-signing-secret" v-model="draft.hmac_secret" type="password" autocomplete="off" />
              </Field>
            </template>
            <ActionError v-if="actionError" :message="actionError" class="col-span-2 text-caption text-danger" />
          </FieldGroup>
        </form>
        <ReadError v-if="connectors.error.value" :message="connectors.error.value" retry-label="Retry" @retry="connectors.reload" />
        <DialogFooter class="flex-row justify-end">
          <Button type="button" variant="outline" @click="adding = false">Cancel</Button>
          <Button type="submit" form="add-source" :disabled="addDisabled">{{ editing ? "Save changes" : "Add source" }}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <Dialog :open="!!fieldEdit" @update:open="(open) => { if (!open) fieldEdit = null; }">
      <DialogContent v-if="fieldEdit" class="top-[50dvh] left-[50dvw] max-w-[calc(100dvw-2rem)]">
        <DialogHeader><DialogTitle>Edit {{ fieldEdit.source.label }}</DialogTitle></DialogHeader>
        <form id="edit-source-field" class="flex flex-col gap-2" @submit.prevent="saveField">
          <Field>
            <FieldLabel for="source-field">{{ sourceFields[fieldEdit.key].label }}</FieldLabel>
            <Input id="source-field" v-model="fieldEdit.value" :required="sourceFields[fieldEdit.key].required" />
          </Field>
          <p v-if="fieldEdit.key === 'key_fields'" class="text-caption text-fg-muted">Comma-separated field paths. Leave empty for the connector's default. Applies to events that arrive after you save.</p>
          <ActionError v-if="actionError" :message="actionError" class="text-caption text-danger" />
        </form>
        <DialogFooter class="flex-row justify-end">
          <Button type="button" variant="outline" @click="fieldEdit = null">Cancel</Button>
          <Button type="submit" form="edit-source-field" :disabled="busy">Save</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>

    <AlertDialog :open="!!pendingDelete" @update:open="(open) => { if (!open) pendingDelete = null; }">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {{ pendingDelete?.label }}?</AlertDialogTitle>
          <AlertDialogDescription>Its webhook URL will stop accepting deliveries.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button @click="deleteSource">Delete source</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
