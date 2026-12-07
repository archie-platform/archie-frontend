<script setup lang="ts">
import { Plus } from "@lucide/vue";
import { computed, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";

import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { MoreMenu } from "@/components/ui/more-menu";
import { ReadError } from "@/components/ui/read-error";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import { errors } from "@/copy/errors";
import { api, describeError, type Trigger, type TriggerInput } from "@/lib/api";
import { fromLines, toLines } from "@/lib/lines";
import { useRead } from "@/lib/use-read";
import { interval } from "@/workflows/use-workflow-list";
import { triggerInput } from "@/pages/events/lib/trigger";

/** With `workflow`, a workflow's id, only the triggers that run it, and new
 * ones run it. */
const props = defineProps<{ workflow?: string }>();

const { data, error, reload } = useRead(() => api.triggers());
const sources = useRead(() => api.eventSources());
const workflows = useRead(() => api.workflowList());
onMounted(() => {
  void reload();
  void sources.reload();
  if (!props.workflow) void workflows.reload();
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
const form = ref({ id: "", name: "", mode: "event", source_id: "", declared_event_type: "", every: "", workflow: "", filter: "", disabled: false });
function open(trigger?: Trigger): void {
  isNew.value = !trigger;
  actionError.value = "";
  form.value = {
    id: trigger?.id ?? "",
    name: trigger?.name ?? "",
    mode: trigger?.every ? "schedule" : "event",
    source_id: trigger?.every ? "" : (trigger?.source_id ?? ""),
    declared_event_type: trigger?.every ? "" : (trigger?.declared_event_type ?? ""),
    every: trigger?.every ?? "",
    workflow: trigger?.workflow_id ?? props.workflow ?? "",
    filter: trigger?.every ? "" : toLines(trigger?.filter ?? {}),
    disabled: trigger ? !trigger.enabled : false,
  };
  editing.value = true;
}
// The page's header button opens this list's dialog; a workflow's start node
// has no page of its own, so it keeps the button above the rows.
defineExpose({ open });

async function submit(): Promise<void> {
  const f = form.value;
  const filter = fromLines(f.filter);
  const input: TriggerInput =
    f.mode === "schedule"
      ? { name: f.name.trim(), every: f.every.trim(), workflow_id: f.workflow, disabled: f.disabled }
      : { name: f.name.trim(), source_id: f.source_id, declared_event_type: f.declared_event_type.trim(), filter, workflow_id: f.workflow, disabled: f.disabled };
  if (await save(f.id, input)) editing.value = false;
}
</script>

<template>
  <div>
    <p v-if="actionError && !editing" role="alert" class="mb-2 text-caption text-danger">{{ actionError }}</p>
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
          <template v-else>{{ row.source }} <span class="font-mono text-caption text-fg-muted">{{ row.declared_event_type }}</span></template>
        </template>
        <template #cell-workflow="{ row }"><RouterLink class="hover:underline" :to="`/workflows/${row.workflow_id}`">{{ row.workflow }}</RouterLink></template>
        <template #cell-filter="{ row }">
          <span v-if="!row.every" class="font-mono text-caption">{{ Object.entries(row.filter ?? {}).map(([k, v]) => `${k}=${v}`).join(", ") }}</span>
        </template>
        <template #cell-enabled="{ row }">
          <Switch size="sm" :model-value="row.enabled" :disabled="busy" :aria-label="`${row.name} on`" @click.stop @update:model-value="save(row.id, { ...triggerInput(row), disabled: !$event })" />
        </template>
        <template #actions="{ row }">
          <MoreMenu :label="`${row.name} actions`"><DropdownMenuItem @select="open(row)">Edit</DropdownMenuItem></MoreMenu>
        </template>
      </DataTable>
    </template>

    <Dialog v-model:open="editing">
      <DialogContent>
        <DialogHeader><DialogTitle>{{ isNew ? "Add trigger" : `Edit ${form.name}` }}</DialogTitle></DialogHeader>
        <form id="trigger-form" class="space-y-3" @submit.prevent="submit">
          <Input v-model="form.name" aria-label="Name" placeholder="Name" pattern="[a-z0-9][a-z0-9-]*" required />
          <ToggleGroup v-model="form.mode" type="single" variant="outline" size="sm" aria-label="Fires on">
            <ToggleGroupItem value="event">Events</ToggleGroupItem>
            <ToggleGroupItem value="schedule">Schedule</ToggleGroupItem>
          </ToggleGroup>
          <template v-if="form.mode === 'event'">
            <Select v-model="form.source_id" required>
              <SelectTrigger class="w-full" aria-label="Source"><SelectValue placeholder="Source" /></SelectTrigger>
              <SelectContent>
                <SelectItem v-for="s in sources.data.value ?? []" :key="s.id" :value="s.id">{{ s.label }}</SelectItem>
              </SelectContent>
            </Select>
            <Input v-model="form.declared_event_type" aria-label="Event type" placeholder="Event type" required />
            <Textarea v-model="form.filter" aria-label="Filter" placeholder="field=value, one per line" class="font-mono" rows="3" />
          </template>
          <Input v-else v-model="form.every" aria-label="Every" placeholder="Every, such as 1h" required />
          <Select v-if="!workflow" v-model="form.workflow" required>
            <SelectTrigger class="w-full" aria-label="Workflow"><SelectValue placeholder="Workflow it runs" /></SelectTrigger>
            <SelectContent>
              <SelectItem v-for="w in workflows.data.value ?? []" :key="w.id" :value="w.id">{{ w.name }}</SelectItem>
            </SelectContent>
          </Select>
          <p v-if="actionError" role="alert" class="text-caption text-danger">{{ actionError }}</p>
        </form>
        <DialogFooter><Button type="submit" form="trigger-form" :disabled="busy">Save</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
