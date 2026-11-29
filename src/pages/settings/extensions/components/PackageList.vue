<script setup lang="ts">
import { Plus } from "@lucide/vue";
import { computed, onMounted, ref } from "vue";

import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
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
import { errors } from "@/copy/errors";
import { api, describeError, type ExtensionInput, type ExtensionKind, type PackageView } from "@/lib/api";
import { useRead } from "@/lib/use-read";
import { fromLines } from "@/lib/lines";

/** The packages of one contract the instance accepted: each is accepted by
 * path and digest, and runs only while its digest matches. */
const props = defineProps<{ kind: ExtensionKind; contract: string; noun: string }>();

const { data, error, reload } = useRead(() => api.packages());
onMounted(reload);

const rows = computed(() => (data.value ?? []).filter((pkg) => pkg.contract === props.contract));

const columns = computed<DataTableColumn<PackageView>[]>(() => [
  { id: "name", label: "Package", fixed: true, sort: (pkg) => pkg.name },
  { id: "version", label: "Version", hide: "sm", width: "8rem", sort: (pkg) => pkg.default_version },
  { id: "managed", label: "Source", hide: "sm", width: "10rem" },
  { id: "digest", label: "Digest", hidden: true, hide: "md", width: "18rem" },
]);

const mcp = computed(() => props.contract === "mcp");

/** What an operator declares about an MCP server's tools. Chat offers a server
 * only when its effects are declared and neither one applies. */
const EFFECT_OPTIONS = [
  { value: "unset", label: "Not declared", effects: undefined },
  { value: "none", label: "No privileged effects", effects: { privilege_change: false, secret_access: false } },
  { value: "privilege_change", label: "Changes privileges", effects: { privilege_change: true, secret_access: false } },
  { value: "secret_access", label: "Accesses secrets", effects: { privilege_change: false, secret_access: true } },
  { value: "both", label: "Changes privileges and accesses secrets", effects: { privilege_change: true, secret_access: true } },
] as const;

const editing = ref(false);
const form = ref({ name: "", path: "", sha256: "", url: "", args: "", egress: "", env: "", credentials: "", tools: "", effects: "unset", settings: "", other: "" });
function open(): void {
  actionError.value = "";
  form.value = { name: "", path: "", sha256: "", url: "", args: "", egress: "", env: "", credentials: "", tools: "[]", effects: "unset", settings: "", other: "" };
  editing.value = true;
}
const list = (text: string) => text.split("\n").map((line) => line.trim()).filter(Boolean);

const busy = ref(false);
const actionError = ref("");
async function submit(): Promise<void> {
  const f = form.value;
  busy.value = true;
  actionError.value = "";
  try {
    const body: ExtensionInput = {
      path: f.path.trim() || undefined,
      sha256: f.sha256.trim() || undefined,
      egress: list(f.egress),
      env: list(f.env),
      settings: fromLines(f.settings),
      credentials: fromLines(f.credentials),
    };
    if (mcp.value) {
      body.url = f.url.trim() || undefined;
      body.args = list(f.args);
      body.tools = JSON.parse(f.tools || "[]");
      body.effects = EFFECT_OPTIONS.find((option) => option.value === f.effects)?.effects;
    }
    await api.acceptExtension(props.kind, f.name.trim(), body);
    editing.value = false;
  } catch (cause) {
    actionError.value = cause instanceof SyntaxError ? `Tools: ${cause.message}` : describeError(cause, errors.common.unknown);
  } finally {
    busy.value = false;
    await reload();
  }
}

const removing = ref<PackageView | null>(null);
async function remove(): Promise<void> {
  if (!removing.value) return;
  busy.value = true;
  actionError.value = "";
  try {
    await api.removeExtension(props.kind, removing.value.name);
  } catch (cause) {
    actionError.value = describeError(cause, errors.common.unknown);
  } finally {
    removing.value = null;
    busy.value = false;
    await reload();
  }
}
</script>

<template>
  <div>
    <p v-if="actionError && !editing" role="alert" class="mb-2 text-caption text-danger">{{ actionError }}</p>
    <ReadError v-if="error" :message="error" retry-label="Retry" @retry="reload" />
    <div v-else-if="!data" role="status" :aria-label="`Loading ${noun}s`" class="space-y-2"><Skeleton class="h-8 w-full" /></div>
    <template v-else>
      <div class="mb-2 flex justify-end">
        <Button size="icon-sm" variant="ghost" :aria-label="`Accept ${noun}`" :title="`Accept ${noun}`" @click="open()"><Plus /></Button>
      </div>
      <DataTable :columns="columns" :rows="rows" :row-key="(pkg) => pkg.name" :storage-key="`packages-${kind}`">
        <template #cell-name="{ row }">
          <span class="flex flex-wrap items-baseline gap-x-2">
            <span class="font-medium">{{ row.display_name || row.name }}</span>
            <span v-if="row.display_name && row.display_name.toLowerCase() !== row.name.toLowerCase()" class="font-mono text-caption text-fg-subtle">{{ row.name }}</span>
          </span>
        </template>
        <template #cell-version="{ row }">{{ row.default_version || "–" }}</template>
        <template #cell-managed="{ row }">
          <Badge :variant="row.managed ? 'outline' : 'idle'">{{ row.managed ? "Catalogue" : "By path" }}</Badge>
        </template>
        <template #cell-digest="{ row }"><span class="font-mono text-caption [overflow-wrap:anywhere]">{{ row.versions.find((v) => v.default)?.digest }}</span></template>
        <template #actions="{ row }">
          <MoreMenu :label="`${row.name} actions`">
            <DropdownMenuItem class="text-danger" @select="removing = row">Remove</DropdownMenuItem>
          </MoreMenu>
        </template>
        <template #empty><Empty><EmptyHeader><EmptyTitle>No {{ noun }}s</EmptyTitle></EmptyHeader></Empty></template>
      </DataTable>
    </template>

    <Dialog v-model:open="editing">
      <DialogContent class="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>Accept {{ noun }}</DialogTitle></DialogHeader>
        <form :id="`package-${kind}`" @submit.prevent="submit">
          <SettingRow label="Name" for="package-name"><Input id="package-name" v-model="form.name" pattern="[a-z0-9][a-z0-9-]*" required /></SettingRow>
          <SettingRow label="Path" for="package-path" hint="The binary on this host."><Input id="package-path" v-model="form.path" class="font-mono" :required="!mcp" /></SettingRow>
          <SettingRow label="SHA-256" for="package-sha" hint="It runs only while the binary has this digest."><Input id="package-sha" v-model="form.sha256" class="font-mono" :required="!mcp" /></SettingRow>
          <template v-if="mcp">
            <SettingRow label="URL" for="package-url" hint="For a server reached over HTTP instead of run from a path."><Input id="package-url" v-model="form.url" type="url" /></SettingRow>
            <SettingRow label="Arguments" for="package-args" hint="One per line."><Textarea id="package-args" v-model="form.args" class="font-mono" rows="2" /></SettingRow>
            <SettingRow label="Tools" for="package-tools" hint="The tools it may offer, as JSON: name, kind, read_only, reversibility, summary."><Textarea id="package-tools" v-model="form.tools" class="font-mono" rows="5" /></SettingRow>
            <SettingRow label="Effects" for="package-effects" hint="Chat offers a server only once this says its tools change no privileges and access no secrets.">
              <Select v-model="form.effects">
                <SelectTrigger id="package-effects" class="w-full"><SelectValue /></SelectTrigger>
                <SelectContent><SelectItem v-for="option in EFFECT_OPTIONS" :key="option.value" :value="option.value">{{ option.label }}</SelectItem></SelectContent>
              </Select>
            </SettingRow>
          </template>
          <SettingRow label="Settings" for="package-settings" hint="key=value, one per line. A key ending in _ref takes engine:key."><Textarea id="package-settings" v-model="form.settings" class="font-mono" rows="3" /></SettingRow>
          <SettingRow label="Credentials" for="package-credentials" hint="slot=credential, one per line."><Textarea id="package-credentials" v-model="form.credentials" class="font-mono" rows="2" /></SettingRow>
          <SettingRow label="Egress" for="package-egress" hint="Hosts it may reach, one per line."><Textarea id="package-egress" v-model="form.egress" class="font-mono" rows="2" /></SettingRow>
          <SettingRow label="Environment" for="package-env" hint="Host variables it may see, one per line."><Textarea id="package-env" v-model="form.env" class="font-mono" rows="2" /></SettingRow>
          <p v-if="actionError" role="alert" class="pt-2 text-caption text-danger">{{ actionError }}</p>
        </form>
        <DialogFooter><Button type="submit" :form="`package-${kind}`" :disabled="busy">Accept and start</Button></DialogFooter>
      </DialogContent>
    </Dialog>

    <AlertDialog :open="!!removing" @update:open="(value) => { if (!value) removing = null; }">
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>Remove {{ removing?.name }}?</AlertDialogTitle></AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction :disabled="busy" @click="remove">Remove</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
