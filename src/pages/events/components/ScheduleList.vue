<script setup lang="ts">
import ActionError from "@/components/ui/action-error/ActionError.vue";
import { Plus } from "@lucide/vue";
import { computed, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";
import { toast } from "vue-sonner";

import { Badge } from "@/components/ui/badge";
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
import { Timestamp } from "@/components/ui/timestamp";
import { errors } from "@/copy/errors";
import { api, describeError, type Schedule, type ScheduleInput } from "@/lib/api";
import { fromLines, toLines } from "@/lib/lines";
import { useRead } from "@/lib/use-read";
import { scheduleDraftFields, scheduleInput } from "@/pages/events/lib/schedule";
import { interval } from "@/workflows/use-workflow-list";

/** With `workflow`, a workflow's id, only the schedules that run it, and new
 * ones run it. */
const props = defineProps<{ workflow?: string }>();

const { data, error, reload } = useRead(() => api.schedules());
const workflows = useRead(() => api.workflowSummaries());
onMounted(() => {
  void reload();
  void workflows.reload();
});
const rows = computed(() => (data.value ?? []).filter((s) => !props.workflow || s.workflow_id === props.workflow));

const columns = computed<DataTableColumn<Schedule>[]>(() => [
  { id: "name", label: "Schedule", fixed: true, width: "auto", sort: (s) => s.name },
  { id: "fires", label: "Fires", fixed: true, hide: "sm", width: "18rem" },
  ...(props.workflow ? [] : [{ id: "workflow", label: "Workflow", hide: "md" as const, width: "14rem", sort: (s: Schedule) => s.workflow }]),
  { id: "next", label: "Next run", hide: "md", width: "12rem" },
  { id: "status", label: "Status", width: "11rem" },
  { id: "enabled", label: "On", fixed: true, width: "5rem" },
]);

function timing(schedule: Schedule): string {
  switch (schedule.kind) {
    case "cron":
      return `${schedule.cron} (${schedule.time_zone})`;
    case "interval":
      return `Every ${interval(schedule.every ?? "")}`;
    case "once":
      return "Once";
    default:
      return schedule.kind;
  }
}

function statusLabel(schedule: Schedule): string {
  if (schedule.status === "armed") return "Armed";
  if (schedule.status === "pending_approval") return "Waiting for approval";
  return "Paused";
}

function statusTone(schedule: Schedule): "ok" | "warn" | "idle" {
  if (schedule.status === "armed") return "ok";
  if (schedule.status === "pending_approval") return "warn";
  return "idle";
}

const busy = ref(false);
const actionError = ref("");
async function save(id: string, input: ScheduleInput): Promise<boolean> {
  if (busy.value) return false;
  busy.value = true;
  actionError.value = "";
  try {
    await (id ? api.putSchedule(id, input) : api.createSchedule(input));
    await reload();
    return true;
  } catch (cause) {
    actionError.value = describeError(cause, errors.common.unknown);
    return false;
  } finally {
    busy.value = false;
  }
}

async function toggle(schedule: Schedule, enabled: boolean): Promise<void> {
  busy.value = true;
  actionError.value = "";
  try {
    await (enabled ? api.resumeSchedule(schedule.id) : api.pauseSchedule(schedule.id));
    await reload();
  } catch (cause) {
    actionError.value = describeError(cause, errors.common.unknown);
  } finally {
    busy.value = false;
  }
}

async function approve(schedule: Schedule): Promise<void> {
  busy.value = true;
  actionError.value = "";
  try {
    await api.approveSchedule(schedule.id);
    await reload();
  } catch (cause) {
    actionError.value = describeError(cause, errors.common.unknown);
  } finally {
    busy.value = false;
  }
}

async function run(schedule: Schedule): Promise<void> {
  busy.value = true;
  actionError.value = "";
  try {
    const result = await api.runSchedule(schedule.id);
    await reload();
    if (result.result === "failed") toast.error(result.error || "The schedule run failed.");
    else if (result.result === "skipped") toast.warning("The run was skipped");
    else toast.success("Run started");
  } catch (cause) {
    actionError.value = describeError(cause, errors.common.unknown);
  } finally {
    busy.value = false;
  }
}

type ScheduleKind = "cron" | "interval" | "once";

function toLocalInput(value?: string | null): string {
  if (!value) return "";
  const at = new Date(value);
  if (Number.isNaN(at.getTime())) return "";
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${at.getFullYear()}-${pad(at.getMonth() + 1)}-${pad(at.getDate())}T${pad(at.getHours())}:${pad(at.getMinutes())}`;
}

function fromLocalInput(value: string): string | null {
  if (!value) return null;
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? null : at.toISOString();
}

const editing = ref(false);
const isNew = ref(true);
const form = ref({
  id: "",
  name: "",
  owner: "",
  purpose: "",
  kind: "cron" as ScheduleKind,
  cron: "",
  every: "",
  at: "",
  time_zone: "UTC",
  workflow: "",
  inputs: "",
  pending: false,
});
const original = ref<Schedule>();
const draftRevision = ref(0);
let openGeneration = 0;
async function open(schedule?: Schedule): Promise<void> {
  const generation = ++openGeneration;
  original.value = schedule;
  isNew.value = !schedule;
  actionError.value = "";
  draftRevision.value = 0;
  const fields = {
    name: schedule?.name ?? "",
    kind: (schedule?.kind || "cron") as ScheduleKind,
    cron: schedule?.cron ?? "",
    every: schedule?.every ?? "",
    at: toLocalInput(schedule?.at),
    time_zone: schedule?.time_zone ?? "UTC",
    workflow: schedule?.workflow_id ?? props.workflow ?? "",
    inputs: toLines(schedule?.inputs ?? {}),
  };
  // An unsaved draft is somebody's work: show it as it was left, and publish
  // over the revision that was read rather than silently on top of a newer one.
  if (schedule) {
    try {
      const draft = await api.scheduleDraft(schedule.id);
      if (generation !== openGeneration) return;
      if (draft) {
        draftRevision.value = draft.revision;
        const fromDraft = scheduleDraftFields(draft);
        Object.assign(fields, { ...fromDraft, at: toLocalInput(fromDraft.at) });
      }
    } catch (cause) {
      if (generation !== openGeneration) return;
      actionError.value = describeError(cause, errors.common.unknown);
      return;
    }
  }
  form.value = {
    id: schedule?.id ?? "",
    owner: schedule?.owner ?? "",
    purpose: schedule?.purpose ?? "",
    pending: false,
    ...fields,
  };
  editing.value = true;
}
defineExpose({ open });

function formInput(): ScheduleInput {
  const f = form.value;
  const base = scheduleInput(original.value, draftRevision.value || undefined);
  return {
    ...base,
    name: f.name.trim(),
    owner: f.owner.trim(),
    purpose: f.purpose.trim(),
    kind: f.kind,
    cron: f.kind === "cron" ? f.cron.trim() : "",
    every: f.kind === "interval" ? f.every.trim() : "",
    at: f.kind === "once" ? fromLocalInput(f.at) : null,
    time_zone: f.kind === "cron" ? f.time_zone.trim() || "UTC" : base.time_zone,
    workflow_id: f.workflow,
    inputs: fromLines(f.inputs),
    ...(!f.id && f.pending ? { pending: true } : {}),
  };
}

async function submit(): Promise<void> {
  if (await save(form.value.id, formInput())) editing.value = false;
}
</script>

<template>
  <div>
    <ActionError v-if="actionError && !editing" :message="actionError" class="mb-2 text-caption text-danger" />
    <ReadError v-if="error" :message="error" retry-label="Retry" @retry="reload" />
    <div v-else-if="!data" role="status" aria-label="Loading schedules" class="space-y-2"><Skeleton class="h-8 w-full" /></div>
    <template v-else>
      <div v-if="workflow" class="mb-2 flex justify-end">
        <Button size="icon-sm" variant="ghost" aria-label="New schedule" title="New schedule" @click="open()"><Plus /></Button>
      </div>
      <Empty v-if="!rows.length">
        <EmptyHeader><EmptyTitle>No schedules</EmptyTitle></EmptyHeader>
        <EmptyContent v-if="!workflow">
          <Button size="sm" @click="open()"><Plus data-icon="inline-start" />New schedule</Button>
        </EmptyContent>
      </Empty>
      <DataTable v-else :columns="columns" :rows="rows" :row-key="(s) => s.id" :storage-key="workflow ? 'workflow-schedules' : 'schedules'">
        <template #cell-name="{ row }">
          <span class="font-medium">{{ row.name }}</span>
          <span class="block text-caption text-fg-muted sm:hidden">{{ timing(row) }}</span>
        </template>
        <template #cell-fires="{ row }">
          <template v-if="row.kind === 'cron'"><span class="font-mono text-caption">{{ row.cron }}</span> <span class="text-caption text-fg-muted">{{ row.time_zone }}</span></template>
          <template v-else-if="row.kind === 'interval'">Every {{ interval(row.every ?? "") }}</template>
          <template v-else-if="row.kind === 'once' && row.at">Once, <Timestamp :at="row.at" /></template>
          <template v-else>{{ row.kind }}</template>
        </template>
        <template #cell-workflow="{ row }"><RouterLink class="hover:underline" :to="`/workflows/${row.workflow_id}`">{{ row.workflow }}</RouterLink></template>
        <template #cell-next="{ row }">
          <Timestamp v-if="row.next_run_at" :at="row.next_run_at" class="text-caption" />
          <span v-else class="text-caption text-fg-muted">–</span>
        </template>
        <template #cell-status="{ row }"><Badge :variant="statusTone(row)">{{ statusLabel(row) }}</Badge></template>
        <template #cell-enabled="{ row }">
          <Switch size="sm" :model-value="row.enabled" :disabled="busy || row.status === 'pending_approval'" :aria-label="`${row.name} on`" @click.stop @update:model-value="toggle(row, $event)" />
        </template>
        <template #actions="{ row }">
          <MoreMenu :label="`${row.name} actions`">
            <DropdownMenuItem v-if="row.status === 'pending_approval'" :disabled="busy" @select="approve(row)">Approve</DropdownMenuItem>
            <DropdownMenuItem :disabled="busy" @select="open(row)">Edit</DropdownMenuItem>
            <DropdownMenuItem :disabled="busy" @select="run(row)">Run now</DropdownMenuItem>
          </MoreMenu>
        </template>
      </DataTable>
    </template>

    <Dialog :open="editing" @update:open="(open) => { if (!busy) editing = open; }">
      <DialogContent class="max-h-[90dvh] overflow-y-auto">
        <DialogHeader><DialogTitle>{{ isNew ? "Add schedule" : `Edit ${form.name}` }}</DialogTitle></DialogHeader>
        <form id="schedule-form" class="space-y-3" @submit.prevent="submit">
          <Input v-model="form.name" aria-label="Name" placeholder="Name" pattern="[a-z0-9][a-z0-9-]*" required />
          <Input v-model="form.owner" aria-label="Owner" placeholder="Owner" />
          <Input v-model="form.purpose" aria-label="Purpose" placeholder="Purpose" />
          <Select v-model="form.kind" required>
            <SelectTrigger class="w-full" aria-label="Kind"><SelectValue /></SelectTrigger>
            <SelectContent><SelectGroup>
              <SelectItem value="cron">Cron</SelectItem>
              <SelectItem value="interval">Interval</SelectItem>
              <SelectItem value="once">One-shot</SelectItem>
            </SelectGroup></SelectContent>
          </Select>
          <template v-if="form.kind === 'cron'">
            <Input v-model="form.cron" aria-label="Cron expression" placeholder="@daily or 0 9 * * 1-5" class="font-mono" required />
            <Input v-model="form.time_zone" aria-label="Time zone" placeholder="Time zone, such as UTC" />
          </template>
          <Input v-else-if="form.kind === 'interval'" v-model="form.every" aria-label="Every" placeholder="Every, such as 1h" required />
          <Input v-else v-model="form.at" type="datetime-local" aria-label="At" required />
          <Select v-if="!workflow" v-model="form.workflow" required>
            <SelectTrigger class="w-full" aria-label="Workflow"><SelectValue placeholder="Workflow it runs" /></SelectTrigger>
            <SelectContent><SelectGroup>
              <SelectItem v-for="w in workflows.data.value ?? []" :key="w.id" :value="w.id">{{ w.name }}</SelectItem>
            </SelectGroup></SelectContent>
          </Select>
          <ReadError v-if="workflows.error.value" :message="workflows.error.value" retry-label="Retry workflows" @retry="workflows.reload" />
          <Textarea v-model="form.inputs" aria-label="Workflow input expressions" placeholder="input=CEL expression, one per line" class="font-mono" rows="3" />
          <div v-if="isNew">
            <div class="flex items-center gap-2">
              <Switch id="schedule-pending" v-model="form.pending" />
              <label for="schedule-pending">Require approval</label>
            </div>
          </div>
          <ActionError v-if="actionError" :message="actionError" class="text-caption text-danger" />
        </form>
        <DialogFooter><Button type="submit" form="schedule-form" :disabled="busy">{{ isNew && form.pending ? 'Save for approval' : 'Publish' }}</Button></DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
