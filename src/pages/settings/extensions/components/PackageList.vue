<script setup lang="ts">
import ActionError from "@/components/ui/action-error/ActionError.vue";
import { Plus } from "@lucide/vue";
import { computed, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";

import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { MoreMenu } from "@/components/ui/more-menu";
import { ReadError } from "@/components/ui/read-error";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SettingRow } from "@/components/ui/setting-row";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { errors } from "@/copy/errors";
import { api, describeError, type Extension, type ExtensionKind, type MCPServerRequest, type PackageView } from "@/lib/api";
import { useRead } from "@/lib/use-read";
import { fromLines } from "@/lib/lines";
import { stateTone } from "@/runs/state";
import { stateText } from "../lib/state";

/** The packages of one contract the instance accepted, which only run while
 * their binary has the accepted digest. */
const props = defineProps<{ kind: ExtensionKind; contract: string; noun: string }>();

const { data, error, reload } = useRead(() => api.packages());
const installs = useRead(() => api.allExtensions());
onMounted(() => {
  void reload();
  void installs.reload();
});

const rows = computed(() => (data.value ?? []).filter((pkg) => pkg.contract === props.contract));
const installationsOf = (pkg: PackageView): Extension[] => (installs.data.value ?? []).filter((ext) => ext.package === pkg.name);

const columns = computed<DataTableColumn<PackageView>[]>(() => [
  { id: "name", label: "Package", fixed: true, sort: (pkg) => pkg.name },
  { id: "contract", label: "Contract", hide: "sm", width: "8rem" },
  { id: "version", label: "Version", hide: "sm", width: "8rem", sort: (pkg) => pkg.default_version },
  { id: "installed", label: "Installed", width: "12rem" },
  { id: "digest", label: "Digest", hidden: true, hide: "md", width: "18rem" },
]);

const busy = ref(false);
const actionError = ref("");

// An MCP server is reached at a URL, so it is the one extension an operator
// accepts here. A connector and a guard arrive as packages from the catalogue.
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

/** list reads one value per line. */
const list = (text: string) => text.split("\n").map((line) => line.trim()).filter(Boolean);

const editing = ref(false);
const form = ref({ name: "", url: "", egress: "", credentials: "", tools: "", effects: "unset" });
function open(): void {
  actionError.value = "";
  form.value = { name: "", url: "", egress: "", credentials: "", tools: "[]", effects: "unset" };
  editing.value = true;
}

async function accept(): Promise<void> {
  const f = form.value;
  busy.value = true;
  actionError.value = "";
  try {
    const body: MCPServerRequest = {
      url: f.url.trim(),
      tools: JSON.parse(f.tools || "[]"),
      effects: EFFECT_OPTIONS.find((option) => option.value === f.effects)?.effects,
      egress: list(f.egress),
      credentials: fromLines(f.credentials),
    };
    await api.putMCPServer(f.name.trim(), body);
    editing.value = false;
  } catch (cause) {
    actionError.value = cause instanceof SyntaxError ? `Tools: ${cause.message}` : describeError(cause, errors.common.unknown);
  } finally {
    busy.value = false;
    await Promise.all([reload(), installs.reload()]);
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
    await Promise.all([reload(), installs.reload()]);
  }
}
</script>

<template>
  <div>
    <ActionError v-if="actionError" :message="actionError" class="mb-2 text-caption text-danger" />
    <ReadError v-if="error" :message="error" retry-label="Retry" @retry="reload" />
    <div v-else-if="!data" role="status" :aria-label="`Loading ${noun}s`" class="space-y-2"><Skeleton class="h-8 w-full" /></div>
    <template v-else>
      <div v-if="mcp" class="mb-2 flex justify-end">
        <Button size="icon-sm" variant="ghost" :aria-label="`Accept ${noun}`" :title="`Accept ${noun}`" @click="open()"><Plus /></Button>
      </div>
      <DataTable :columns="columns" :rows="rows" :row-key="(pkg) => pkg.name" :storage-key="`packages-${kind}`">
        <template #cell-name="{ row }">
          <span class="flex flex-wrap items-baseline gap-x-2">
            <span class="font-medium">{{ row.display_name || row.name }}</span>
            <span v-if="row.display_name && row.display_name.toLowerCase() !== row.name.toLowerCase()" class="font-mono text-caption text-fg-subtle">{{ row.name }}</span>
          </span>
        </template>
        <template #cell-contract="{ row }"><span class="font-mono text-caption text-fg-subtle">{{ row.contract }}</span></template>
        <template #cell-version="{ row }">{{ row.default_version || "–" }}</template>
        <template #cell-installed="{ row }">
          <span v-if="installationsOf(row).length" class="flex flex-wrap items-center gap-1">
            <Badge
              v-for="ext in installationsOf(row)"
              :key="ext.id"
              :variant="stateTone(ext.state === 'running' ? 'succeeded' : ext.state)"
              :title="ext.error || `${ext.name}, ${ext.scope} installation`"
              >{{ stateText(ext.state) }}</Badge
            >
          </span>
          <span v-else class="text-caption text-fg-subtle">Not installed</span>
        </template>
        <template #cell-digest="{ row }"><span class="font-mono text-caption [overflow-wrap:anywhere]">{{ row.versions?.find((v) => v.default)?.digest }}</span></template>
        <template #actions="{ row }">
          <MoreMenu :label="`${row.name} actions`">
            <DropdownMenuItem class="text-danger" @select="removing = row">Remove</DropdownMenuItem>
          </MoreMenu>
        </template>
        <template #empty>
          <Empty v-if="kind === 'guards'">
            <EmptyHeader>
              <EmptyTitle>No third-party guard packages installed.</EmptyTitle>
              <EmptyDescription>Built-in guards remain active.</EmptyDescription>
            </EmptyHeader>
            <EmptyContent>
              <Button as-child variant="outline" size="sm">
                <RouterLink :to="{ path: '/settings/extensions/marketplace', query: { kind: 'guards' } }">Browse Marketplace</RouterLink>
              </Button>
            </EmptyContent>
          </Empty>
          <Empty v-else><EmptyHeader><EmptyTitle>No {{ noun }}s</EmptyTitle></EmptyHeader></Empty>
        </template>
      </DataTable>
    </template>

    <Dialog v-model:open="editing">
      <DialogContent class="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
        <DialogHeader><DialogTitle>Accept {{ noun }}</DialogTitle></DialogHeader>
        <form :id="`package-${kind}`" @submit.prevent="accept">
          <SettingRow label="Name" for="package-name"><Input id="package-name" v-model="form.name" pattern="[a-z0-9][a-z0-9-]*" required /></SettingRow>
          <SettingRow label="URL" for="package-url"><Input id="package-url" v-model="form.url" type="url" required /></SettingRow>
          <SettingRow label="Tools" for="package-tools" hint="Tools as JSON: name, kind, read_only, reversibility, summary."><Textarea id="package-tools" v-model="form.tools" class="font-mono" rows="5" /></SettingRow>
          <SettingRow label="Effects" for="package-effects" hint="Chat only offers a server declared to change no privileges and access no secrets.">
            <Select v-model="form.effects">
              <SelectTrigger id="package-effects" class="w-full"><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem v-for="option in EFFECT_OPTIONS" :key="option.value" :value="option.value">{{ option.label }}</SelectItem></SelectContent>
            </Select>
          </SettingRow>
          <SettingRow label="Credentials" for="package-credentials" hint="slot=credential, one per line."><Textarea id="package-credentials" v-model="form.credentials" class="font-mono" rows="2" /></SettingRow>
          <SettingRow label="Egress" for="package-egress" hint="One host per line."><Textarea id="package-egress" v-model="form.egress" class="font-mono" rows="2" /></SettingRow>
          <ActionError v-if="actionError" :message="actionError" class="pt-2 text-caption text-danger" />
        </form>
        <DialogFooter><Button type="submit" :form="`package-${kind}`" :disabled="busy">Accept and start</Button></DialogFooter>
      </DialogContent>
    </Dialog>

    <AlertDialog :open="!!removing" @update:open="(value) => { if (!value) removing = null; }">
      <AlertDialogContent>
        <AlertDialogHeader><AlertDialogTitle>Remove {{ removing?.name }}?</AlertDialogTitle></AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button variant="destructive" :disabled="busy" @click="remove">Remove</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
