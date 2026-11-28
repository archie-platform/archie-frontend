<script setup lang="ts">
definePage({
  name: "workflows",
  // Links written as /workflows?workflow=<id> open that workflow's page.
  beforeEnter: (to) => {
    const { workflow, ...query } = to.query;
    if (typeof workflow === "string" && workflow) {
      return { name: "workflow", params: { id: workflow }, query, replace: true };
    }
    return true;
  },
  meta: {
    label: "Workflows",
    description: "Workflows and run history.",
    section: "workflows",
  },
});

import UserReference from "@/org/UserReference.vue";
import { ref } from "vue";
import { useRouter } from "vue-router";
import { useMediaQuery } from "@vueuse/core";
import { Copy, ListChecks, Plus, Trash2 } from "@lucide/vue";
import { toast } from "vue-sonner";

import ListFilter from "@/base/ListFilter.vue";
import PageHeader from "@/base/PageHeader.vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "@/components/ui/context-menu";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { ReadError } from "@/components/ui/read-error";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Timestamp } from "@/components/ui/timestamp";
import { errors } from "@/copy/errors";
import { api, describeError } from "@/lib/api";
import { useSysQuery } from "@/lib/sys-query";
import { stateTone } from "@/runs/state";
import { useWorkflowList, type WorkflowRow } from "@/workflows/use-workflow-list";
import WorkflowDelivery from "@/workflows/WorkflowDelivery.vue";
import WorkflowLastRun from "@/workflows/WorkflowLastRun.vue";
import WorkflowRowActions from "@/workflows/WorkflowRowActions.vue";

const router = useRouter();
const { query, clear } = useSysQuery();
const { rows, error, partial, loading, reload, triggersKnown, runsKnown } = useWorkflowList(query);
const wide = useMediaQuery("(min-width: 1024px)");

const open = (id: string) => void router.push({ path: `/workflows/${id}` });
const openRuns = (name: string) => void router.push({ path: "/runs", query: { sys_query: `workflowLIKE${name}` } });
const startsText = (row: WorkflowRow) => row.starts[0] ?? "";
const startsMore = (row: WorkflowRow) => row.starts.slice(1);
const lastTo = (row: WorkflowRow) => (row.last ? `/runs/${row.last.id}` : undefined);
const versionLabel = (row: WorkflowRow) => (row.version ? `v${row.version}` : "");
const stepsLabel = (row: WorkflowRow) => `${row.steps} ${row.steps === 1 ? "step" : "steps"}`;

// A copy starts as a draft under a free name, so nothing is published until it is.
async function copy(row: WorkflowRow): Promise<void> {
  const taken = new Set(rows.value.map((r) => r.name));
  let next = `${row.name}-copy`;
  for (let n = 2; taken.has(next); n++) next = `${row.name}-copy-${n}`;
  try {
    const draft = await api.workflowDraft(row.id);
    const { id } = await api.createWorkflow(next);
    await api.putWorkflowDraft(id, draft?.body ?? row.body, 0);
    open(id);
  } catch (cause) {
    toast.error(describeError(cause, errors.common.unknown));
  }
}

async function setEnabled(row: WorkflowRow, enabled: boolean): Promise<void> {
  try {
    await api.setWorkflowEnabled(row.id, enabled);
  } catch (cause) {
    toast.error(describeError(cause, errors.common.unknown));
  }
  await reload();
}

// Deleting a workflow discards its draft too.
const deleting = ref<WorkflowRow | null>(null);
async function remove(row: WorkflowRow): Promise<void> {
  try {
    await api.deleteWorkflow(row.id);
  } catch (cause) {
    toast.error(describeError(cause, errors.common.unknown));
  }
  await reload();
}

// A new workflow is built on the canvas, as a draft.
const creating = ref(false);
const name = ref("");
const createError = ref("");
async function create(): Promise<void> {
  const next = name.value.trim();
  if (rows.value.some((row) => row.name === next)) {
    createError.value = `${next} already exists`;
    return;
  }
  try {
    const { id } = await api.createWorkflow(next);
    await api.putWorkflowDraft(id, "steps: []\n", 0);
    creating.value = false;
    open(id);
  } catch (cause) {
    createError.value = describeError(cause, errors.common.unknown);
  }
}
</script>

<template>
  <div>
    <PageHeader title="Workflows">
      <ListFilter label="Filter workflows" fields="id, name, created_by, enabled, version" example="nameLIKEdeploy" />
      <Button size="icon-sm" variant="ghost" aria-label="New workflow" title="New workflow" @click="creating = true"><Plus /></Button>
    </PageHeader>

    <ReadError v-if="error" class="mb-4" :message="error" retry-label="Retry" @retry="reload" />
    <p v-if="partial" class="mb-2 text-caption text-danger" role="alert">{{ partial }}</p>
    <p v-if="loading" class="flex items-center gap-2 text-label text-fg-muted"><Spinner />Loading workflows…</p>

    <Empty v-else-if="!rows.length && !error">
      <EmptyHeader>
        <EmptyTitle>{{ query ? "No workflow matches the filter" : "No workflows" }}</EmptyTitle>
      </EmptyHeader>
      <EmptyContent>
        <Button v-if="query" size="sm" variant="outline" @click="clear">Clear filter</Button>
        <Button v-else size="sm" variant="outline" @click="creating = true"><Plus data-icon="inline-start" />New workflow</Button>
      </EmptyContent>
    </Empty>

    <Table v-else-if="wide && rows.length" class="table-fixed" aria-label="Workflows">
      <TableHeader>
        <TableRow>
          <TableHead class="w-[22%]">Workflow</TableHead>
          <TableHead class="w-14"><span class="sr-only">Enabled</span></TableHead>
          <TableHead class="w-[22%]">Starts from</TableHead>
          <TableHead class="w-16">Steps</TableHead>
          <TableHead class="w-[16%]">Last run</TableHead>
          <TableHead class="w-[16%]">Runs</TableHead>
          <TableHead class="w-40">Published</TableHead>
          <TableHead class="w-24"><span class="sr-only">Actions</span></TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <ContextMenu v-for="row in rows" :key="row.id">
          <ContextMenuTrigger as-child>
            <TableRow class="cursor-pointer align-middle" @click="open(row.id)">
              <TableCell class="whitespace-normal">
                <span class="flex min-w-0 items-center gap-2">
                  <RouterLink :to="`/workflows/${row.id}`" class="min-w-0 truncate font-medium hover:underline focus-visible:outline-2 focus-visible:outline-ring" @click.stop>{{ row.name }}</RouterLink>
                  <span class="shrink-0 text-caption text-fg-subtle">{{ versionLabel(row) }}</span>
                  <Badge v-if="row.draft" variant="outline" class="shrink-0">Draft</Badge>
                </span>
              </TableCell>
              <TableCell @click.stop @keydown.stop>
                <Switch v-if="row.version" size="sm" :model-value="row.enabled" :aria-label="`${row.name} enabled`" @update:model-value="setEnabled(row, $event)" />
              </TableCell>
              <TableCell class="whitespace-normal">
                <span v-if="startsText(row)" class="flex min-w-0 items-center gap-1.5">
                  <span class="truncate">{{ startsText(row) }}</span>
                  <Badge v-if="startsMore(row).length" variant="secondary" :title="startsMore(row).join('\n')">+{{ startsMore(row).length }}</Badge>
                </span>
                <span v-else-if="triggersKnown" class="text-fg-subtle">Manual</span>
              </TableCell>
              <TableCell class="tabular-nums">{{ row.steps }}</TableCell>
              <TableCell><WorkflowLastRun :to="lastTo(row)" :state="row.last?.state" :tone="row.last && stateTone(row.last.state)" :at="row.last?.created_at" :running="row.running" :known="runsKnown" /></TableCell>
              <TableCell><WorkflowDelivery :counts="{ completed: row.succeeded }" :runs="row.runs" /><span v-if="!row.runs && runsKnown" class="text-caption text-fg-subtle">No runs</span></TableCell>
              <TableCell class="whitespace-normal">
                <span class="flex flex-col gap-0.5"><Timestamp :at="row.published" /><UserReference v-if="row.by" :id="row.by" class="truncate text-caption" /></span>
              </TableCell>
              <TableCell class="text-right">
                <WorkflowRowActions :id="row.id" :name="row.name" :yaml="row.body" :published="!!row.version" :enabled="row.enabled" @runs="openRuns(row.name)" @duplicate="copy(row)" @delete="deleting = row" />
              </TableCell>
            </TableRow>
          </ContextMenuTrigger>
          <ContextMenuContent class="min-w-40">
            <ContextMenuItem v-if="row.version" @select="openRuns(row.name)"><ListChecks />Open runs</ContextMenuItem>
            <ContextMenuItem @select="copy(row)"><Copy />Duplicate</ContextMenuItem>
            <ContextMenuItem variant="destructive" @select="deleting = row"><Trash2 />{{ row.version ? "Delete" : "Discard" }}</ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>
      </TableBody>
    </Table>

    <ul v-else-if="rows.length" class="flex flex-col gap-2" aria-label="Workflows">
      <li v-for="row in rows" :key="row.id">
        <ContextMenu>
          <ContextMenuTrigger as-child>
            <Card class="cursor-pointer gap-2.5 px-4 py-3 transition-colors hover:bg-secondary/60" @click="open(row.id)">
              <div class="flex items-center gap-2">
                <RouterLink :to="`/workflows/${row.id}`" class="min-w-0 truncate text-label font-medium focus-visible:outline-2 focus-visible:outline-ring" @click.stop>{{ row.name }}</RouterLink>
                <span class="shrink-0 text-caption text-fg-subtle">{{ versionLabel(row) }}</span>
                <Badge v-if="row.draft" variant="outline" class="shrink-0">Draft</Badge>
                <Switch v-if="row.version" size="sm" class="ml-auto" :model-value="row.enabled" :aria-label="`${row.name} enabled`" @click.stop @update:model-value="setEnabled(row, $event)" />
                <WorkflowRowActions :id="row.id" :name="row.name" :yaml="row.body" :published="!!row.version" :enabled="row.enabled" :class="row.version ? '' : 'ml-auto'" @runs="openRuns(row.name)" @duplicate="copy(row)" @delete="deleting = row" />
              </div>
              <p class="flex min-w-0 items-center gap-1.5 text-caption text-fg-muted">
                <span class="truncate">{{ startsText(row) || (triggersKnown ? "Manual" : "") }}</span>
                <Badge v-if="startsMore(row).length" variant="secondary" :title="startsMore(row).join('\n')">+{{ startsMore(row).length }}</Badge>
                <span class="ml-auto shrink-0">{{ stepsLabel(row) }}</span>
              </p>
              <UserReference v-if="row.by" :id="row.by" class="truncate text-caption" />
              <div class="flex items-start justify-between gap-3">
                <WorkflowLastRun :to="lastTo(row)" :state="row.last?.state" :tone="row.last && stateTone(row.last.state)" :at="row.last?.created_at" :running="row.running" :known="runsKnown" />
                <div class="flex flex-col items-end gap-1 text-caption text-fg-muted">
                  <WorkflowDelivery :counts="{ completed: row.succeeded }" :runs="row.runs" />
                </div>
              </div>
            </Card>
          </ContextMenuTrigger>
          <ContextMenuContent class="min-w-40">
            <ContextMenuItem v-if="row.version" @select="openRuns(row.name)"><ListChecks />Open runs</ContextMenuItem>
            <ContextMenuItem @select="copy(row)"><Copy />Duplicate</ContextMenuItem>
            <ContextMenuItem variant="destructive" @select="deleting = row"><Trash2 />{{ row.version ? "Delete" : "Discard" }}</ContextMenuItem>
          </ContextMenuContent>
        </ContextMenu>
      </li>
    </ul>

    <Dialog v-model:open="creating" @update:open="(now) => { if (now) { name = ''; createError = ''; } }">
      <DialogContent class="sm:max-w-md">
        <DialogHeader><DialogTitle>New workflow</DialogTitle></DialogHeader>
        <form id="new-workflow" class="flex min-h-0 flex-col gap-3" @submit.prevent="create">
          <Input v-model="name" aria-label="Name" placeholder="Name" pattern="[a-z0-9]+([.\-][a-z0-9]+)*" required />
          <p v-if="createError" role="alert" class="text-caption text-danger">{{ createError }}</p>
        </form>
        <DialogFooter><Button type="submit" form="new-workflow" :disabled="!name">Create</Button></DialogFooter>
      </DialogContent>
    </Dialog>

    <AlertDialog :open="deleting !== null" @update:open="(now: boolean) => { if (!now) deleting = null; }">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{{ deleting?.version ? "Delete" : "Discard" }} the {{ deleting?.name }} workflow?</AlertDialogTitle>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" @click="deleting && remove(deleting)">{{ deleting?.version ? "Delete" : "Discard" }}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
