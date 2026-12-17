<script setup lang="ts">
import ActionError from "@/components/ui/action-error/ActionError.vue";
import { Plus } from "@lucide/vue";
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink } from "vue-router";

import CodeView from "@/base/CodeView.vue";

import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { MoreMenu } from "@/components/ui/more-menu";
import { ReadError } from "@/components/ui/read-error";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { errors } from "@/copy/errors";
import { api, describeError, type Trigger, type TriggerInput } from "@/lib/api";
import type { components } from "@/lib/contract.gen";
import { fromLines, toLines } from "@/lib/lines";
import { useRead } from "@/lib/use-read";
import { interval } from "@/workflows/use-workflow-list";
import { triggerInput, draftFields } from "@/pages/events/lib/trigger";

/** With `workflow`, a workflow's id, only the triggers that run it, and new
 * ones run it. */
const props = defineProps<{ workflow?: string }>();

const { data, error, reload } = useRead(() => api.triggers());
const sources = useRead(() => api.eventSources());
const workflows = useRead(() => api.workflowSummaries());
const connectors = useRead(() => api.extensions("connectors"));
onMounted(() => {
  void reload();
  void sources.reload();
  void workflows.reload();
  void connectors.reload();
});
const rows = computed(() => (data.value ?? []).filter((t) => !props.workflow || t.workflow_id === props.workflow));

const columns = computed<DataTableColumn<Trigger>[]>(() => [
  { id: "name", label: "Trigger", fixed: true, width: "auto", sort: (t) => t.name },
  { id: "fires", label: "Fires on", fixed: true, hide: "sm", width: "18rem" },
  ...(props.workflow ? [] : [{ id: "workflow", label: "Workflow", hide: "md" as const, width: "14rem", sort: (t: Trigger) => t.workflow }]),
  { id: "filter", label: "Filter", hidden: true, hide: "md", width: "16rem" },
  { id: "enabled", label: "On", fixed: true, width: "5rem" },
]);

const busy = ref(false);
const actionError = ref("");
/** save changes the trigger id names, or adds one when id is empty. */
async function save(id: string, input: TriggerInput): Promise<boolean> {
  if (busy.value) return false;
  busy.value = true;
  actionError.value = "";
  try {
    await (id ? api.putTrigger(id, input) : api.createTrigger(input));
    await reload();
    return true;
  } catch (cause) {
    actionError.value = describeError(cause, errors.common.unknown);
    return false;
  } finally {
    busy.value = false;
  }
}

const editing = ref(false);
const isNew = ref(true);
const form = ref({ id: "", name: "", owner: "", purpose: "", mode: "event", source_id: "", declared_event_type: "", every: "", workflow: "", filter: "", when: "", inputs: "", within: "", pending: false, disabled: false });
const original = ref<Trigger>();
const draftRevision = ref(0);
let openGeneration = 0;
const eventTypes = computed(() => {
  const source = sources.data.value?.find((s) => s.id === form.value.source_id);
  return connectors.data.value?.find((c) => c.name === source?.connector)?.capabilities?.events ?? [];
});
const workflowInputs = computed(() => {
  const inputs = workflows.data.value?.find((w) => w.id === form.value.workflow)?.inputs;
  return inputs ? Object.keys(inputs) : [];
});
const preview = ref<components["schemas"]["EventsDryRunPreview"]>();
const previewError = ref("");
const previewBusy = ref(false);
let previewGeneration = 0;
watch([form, editing], () => { previewGeneration++; preview.value = undefined; previewError.value = ""; previewBusy.value = false; }, { deep: true, flush: "sync" });
async function open(trigger?: Trigger): Promise<void> {
  const generation = ++openGeneration;
  original.value = trigger;
  isNew.value = !trigger;
  actionError.value = "";
  draftRevision.value = 0;
  const fields = {
    name: trigger?.name ?? "",
    source_id: trigger?.every ? "" : (trigger?.source_id ?? ""),
    declared_event_type: trigger?.every ? "" : (trigger?.declared_event_type ?? ""),
    workflow: trigger?.workflow_id ?? props.workflow ?? "",
    filter: trigger?.every ? "" : toLines(trigger?.filter ?? {}),
    when: trigger?.when ?? "",
    inputs: toLines(trigger?.inputs ?? {}),
    within: trigger?.within ?? "",
  };
  // An unsaved draft is somebody's work: show it as it was left, and publish
  // over the revision that was read rather than silently on top of a newer one.
  if (trigger && !trigger.every) {
    try {
      const draft = await api.triggerDraft(trigger.id);
      if (generation !== openGeneration) return;
      if (draft) {
        draftRevision.value = draft.revision;
        Object.assign(fields, draftFields(draft));
      }
    } catch (cause) {
      if (generation !== openGeneration) return;
      actionError.value = describeError(cause, errors.common.unknown);
      return;
    }
  }
  form.value = {
    id: trigger?.id ?? "",
    owner: trigger?.owner ?? "",
    purpose: trigger?.purpose ?? "",
    mode: trigger?.every ? "schedule" : "event",
    every: trigger?.every ?? "",
    pending: false,
    disabled: trigger ? !trigger.enabled : false,
    ...fields,
  };
  editing.value = true;
}
// The page's header button opens this list's dialog; a workflow's start node
// has no page of its own, so it keeps the button above the rows.
defineExpose({ open });

function formInput(): TriggerInput {
  const f = form.value;
  const existing = original.value ? triggerInput(original.value, draftRevision.value || undefined) : undefined;
  return f.mode === "schedule"
    ? { ...existing, name: f.name.trim(), every: f.every.trim(), workflow_id: f.workflow, disabled: f.disabled }
    : { ...existing, name: f.name.trim(), owner: f.owner.trim(), purpose: f.purpose.trim(), source_id: f.source_id, declared_event_type: f.declared_event_type.trim(), filter: fromLines(f.filter), when: f.when.trim(), inputs: fromLines(f.inputs), within: f.within.trim(), workflow_id: f.workflow, disabled: f.disabled, ...(!f.id && f.pending ? { pending: true } : {}) };
}

async function submit(): Promise<void> {
  if (await save(form.value.id, formInput())) editing.value = false;
}

async function toggle(trigger: Trigger, enabled: boolean): Promise<void> {
  if (trigger.every) {
    await save(trigger.id, { ...triggerInput(trigger), disabled: !enabled });
    return;
  }
  busy.value = true;
  actionError.value = "";
  try {
    await (enabled ? api.resumeTrigger(trigger.id) : api.pauseTrigger(trigger.id));
    await reload();
  } catch (cause) {
    actionError.value = describeError(cause, errors.common.unknown);
  } finally {
    busy.value = false;
  }
}

async function approve(trigger: Trigger): Promise<void> {
  busy.value = true;
  actionError.value = "";
  try {
    await api.approveTrigger(trigger.id);
    await reload();
  } catch (cause) {
    actionError.value = describeError(cause, errors.common.unknown);
  } finally {
    busy.value = false;
  }
}

async function runPreview(): Promise<void> {
  const generation = ++previewGeneration;
  previewBusy.value = true;
  preview.value = undefined;
  previewError.value = "";
  try {
    const { source_id, declared_event_type, event_type_id, mapping_id, workflow_id, filter, when, inputs } = formInput();
    const result = await api.previewTrigger({ source_id, declared_event_type, event_type_id, mapping_id, workflow_id, filter, when, inputs });
    if (generation === previewGeneration) preview.value = result;
  } catch (cause) {
    if (generation === previewGeneration) previewError.value = describeError(cause, errors.common.unknown);
  } finally {
    if (generation === previewGeneration) previewBusy.value = false;
  }
}
</script>

<template>
  <div>
    <ActionError v-if="actionError && !editing" :message="actionError" class="mb-2 text-caption text-danger" />
    <ReadError v-if="error" :message="error" retry-label="Retry" @retry="reload" />
    <div v-else-if="!data" role="status" aria-label="Loading triggers" class="space-y-2"><Skeleton class="h-8 w-full" /></div>
    <template v-else>
      <div v-if="workflow" class="mb-2 flex justify-end">
        <Button size="icon-sm" variant="ghost" aria-label="New trigger" title="New trigger" @click="open()"><Plus /></Button>
      </div>
      <Empty v-if="!rows.length">
        <EmptyHeader><EmptyTitle>No triggers</EmptyTitle></EmptyHeader>
        <EmptyContent v-if="!workflow">
          <Button size="sm" @click="open()"><Plus data-icon="inline-start" />New trigger</Button>
        </EmptyContent>
      </Empty>
      <DataTable v-else :columns="columns" :rows="rows" :row-key="(t) => t.id" :storage-key="workflow ? 'workflow-triggers' : 'triggers'">
        <template #cell-name="{ row }"><span class="font-medium">{{ row.name }}</span><span class="block text-caption text-fg-muted sm:hidden">{{ row.every ? `Every ${interval(row.every)}` : `${row.source} ${row.declared_event_type}` }}</span></template>
        <template #cell-fires="{ row }">
          <template v-if="row.every">Every {{ interval(row.every) }}</template>
          <span v-else class="inline-flex items-baseline gap-1"><span>{{ row.source }}</span><span class="font-mono text-caption text-fg-muted">{{ row.declared_event_type }}</span></span>
        </template>
        <template #cell-workflow="{ row }"><RouterLink class="hover:underline" :to="`/workflows/${row.workflow_id}`">{{ row.workflow }}</RouterLink></template>
        <template #cell-filter="{ row }">
          <span v-if="!row.every" class="font-mono text-caption">{{ Object.entries(row.filter ?? {}).map(([k, v]) => `${k}=${v}`).join(", ") }}</span>
        </template>
        <template #cell-enabled="{ row }">
          <Switch size="sm" :model-value="row.enabled" :disabled="busy || (!row.every && row.status === 'pending_approval')" :aria-label="`${row.name} on`" @click.stop @update:model-value="toggle(row, $event)" />
        </template>
        <template #actions="{ row }">
          <MoreMenu :label="`${row.name} actions`">
            <DropdownMenuItem v-if="row.status === 'pending_approval'" :disabled="busy" @select="approve(row)">Approve</DropdownMenuItem>
            <DropdownMenuItem :disabled="busy" @select="open(row)">Edit</DropdownMenuItem>
          </MoreMenu>
        </template>
      </DataTable>
    </template>

    <Dialog :open="editing" @update:open="(open) => { if (!busy) editing = open; }">
      <DialogContent class="max-h-[90dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>{{ isNew ? "Add trigger" : `Edit ${form.name}` }}</DialogTitle></DialogHeader>
        <form id="trigger-form" class="space-y-3" @submit.prevent="submit">
          <Input v-model="form.name" aria-label="Name" placeholder="Name" pattern="[a-z0-9][a-z0-9-]*" required />
          <template v-if="form.mode === 'event'">
            <Input v-model="form.owner" aria-label="Owner" placeholder="Owner" required />
            <Input v-model="form.purpose" aria-label="Purpose" placeholder="Purpose" required />
          </template>
          <ToggleGroup v-model="form.mode" type="single" variant="outline" size="sm" aria-label="Fires on">
            <ToggleGroupItem value="event">Events</ToggleGroupItem>
            <ToggleGroupItem value="schedule">Schedule</ToggleGroupItem>
          </ToggleGroup>
          <template v-if="form.mode === 'event'">
            <Select v-model="form.source_id" required @update:model-value="form.declared_event_type = ''">
              <SelectTrigger class="w-full" aria-label="Source"><SelectValue placeholder="Source" /></SelectTrigger>
              <SelectContent><SelectGroup>
                <SelectItem v-for="s in sources.data.value ?? []" :key="s.id" :value="s.id">{{ s.label }}</SelectItem>
              </SelectGroup></SelectContent>
            </Select>
            <ReadError v-if="sources.error.value" :message="sources.error.value" retry-label="Retry sources" @retry="sources.reload" />
            <ReadError v-if="connectors.error.value" :message="connectors.error.value" retry-label="Retry connectors" @retry="connectors.reload" />
            <Select v-if="eventTypes.length" v-model="form.declared_event_type" required>
              <SelectTrigger class="w-full" aria-label="Event type"><SelectValue placeholder="Event type" /></SelectTrigger>
              <SelectContent><SelectGroup>
                <SelectItem v-if="form.declared_event_type && !eventTypes.some((e) => e.name === form.declared_event_type)" :value="form.declared_event_type">{{ form.declared_event_type }}</SelectItem>
                <SelectItem v-for="event in eventTypes" :key="event.name" :value="event.name">{{ event.name }}</SelectItem>
              </SelectGroup></SelectContent>
            </Select>
            <Input v-else v-model="form.declared_event_type" aria-label="Event type" placeholder="Event type" :disabled="connectors.loading.value || !!connectors.error.value" required />
            <Textarea v-model="form.filter" aria-label="Filter" placeholder="field=value, one per line" class="font-mono" rows="3" />
            <Input v-model="form.when" aria-label="Condition (CEL)" placeholder="Condition (CEL)" />
            <p v-if="workflowInputs.length" class="text-caption text-fg-muted">Workflow inputs: {{ workflowInputs.join(", ") }}</p>
            <Textarea v-model="form.inputs" aria-label="Workflow input expressions" placeholder="input=CEL expression, one per line" class="font-mono" rows="3" />
          </template>
          <Input v-else v-model="form.every" aria-label="Every" placeholder="Every, such as 1h" required />
          <Select v-if="!workflow" v-model="form.workflow" required>
            <SelectTrigger class="w-full" aria-label="Workflow"><SelectValue placeholder="Workflow it runs" /></SelectTrigger>
            <SelectContent><SelectGroup>
              <SelectItem v-for="w in workflows.data.value ?? []" :key="w.id" :value="w.id">{{ w.name }}</SelectItem>
            </SelectGroup></SelectContent>
          </Select>
          <ReadError v-if="workflows.error.value" :message="workflows.error.value" retry-label="Retry workflows" @retry="workflows.reload" />
          <template v-if="form.mode === 'event'">
            <Button type="button" variant="outline" size="sm" :disabled="previewBusy || !form.source_id || !form.declared_event_type || !form.workflow" @click="runPreview">Preview</Button>
            <ActionError v-if="previewError" :message="previewError" class="text-caption text-danger" />
            <template v-if="preview">
              <p class="text-caption">{{ preview.matched }} matched of {{ preview.evaluated }} events</p>
              <div v-for="event in preview.events ?? []" :key="event.event_id">
                <p class="text-caption">{{ event.event_id }}<span v-if="event.failure">: {{ event.failure }}</span></p>
                <CodeView :code="JSON.stringify(event.run_input ?? event.inputs ?? {}, null, 2)" lang="json" />
              </div>
            </template>
          </template>
          <div v-if="isNew && form.mode === 'event'">
            <div class="flex items-center gap-2">
              <Switch id="trigger-pending" v-model="form.pending" />
              <label for="trigger-pending">Require approval</label>
            </div>
          </div>
          <ActionError v-if="actionError" :message="actionError" class="text-caption text-danger" />
        </form>
        <DialogFooter><Button type="submit" form="trigger-form" :disabled="busy">{{ isNew && form.mode === 'event' && form.pending ? 'Save for approval' : 'Publish' }}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
