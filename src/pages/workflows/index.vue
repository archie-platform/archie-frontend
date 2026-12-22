<script setup lang="ts">
import ActionError from "@/components/ui/action-error/ActionError.vue";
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
    description: "Workflows, their triggers and last run.",
    section: "workflows",
  },
});

import UserReference from "@/org/UserReference.vue";
import { ref } from "vue";
import { useRouter } from "vue-router";
import { useMediaQuery } from "@vueuse/core";
import { Copy, ListChecks, Plus, Trash2 } from "@lucide/vue";
import ListFilter from "@/base/ListFilter.vue";
import PageHeader from "@/base/PageHeader.vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ContextMenu, ContextMenuContent, ContextMenuItem, ContextMenuTrigger } from "@/components/ui/context-menu";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Empty, EmptyContent, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { Input } from "@/components/ui/input";
import { ReadError } from "@/components/ui/read-error";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Timestamp } from "@/components/ui/timestamp";
import { errors } from "@/copy/errors";
import { api, describeError } from "@/lib/api";
import { STARTER_WORKFLOW_SCRIPT } from "@/stores/workflows";
import { useSysQuery } from "@/lib/sys-query";
import { stateTone } from "@/runs/state";
import { useWorkflowList, type WorkflowRow } from "@/workflows/use-workflow-list";
import WorkflowDelivery from "@/workflows/WorkflowDelivery.vue";
import WorkflowLastRun from "@/workflows/WorkflowLastRun.vue";
import WorkflowRowActions from "@/workflows/WorkflowRowActions.vue";

const router = useRouter();
const { query, clear } = useSysQuery();
const { rows, error, partial, loading, loadingMore, more, loadMore, reload, triggersKnown, runsKnown } = useWorkflowList(query);
const wide = useMediaQuery("(min-width: 1024px)");

const open = (id: string) => void router.push({ path: `/workflows/${id}` });
const openRuns = (name: string) => void router.push({ path: "/runs", query: { sys_query: `workflowLIKE${name}` } });
const startsText = (row: WorkflowRow) => row.starts[0] ?? "";
const startsMore = (row: WorkflowRow) => row.starts.slice(1);
const lastTo = (row: WorkflowRow) => (row.last ? `/runs/${row.last.id}` : undefined);
const versionLabel = (row: WorkflowRow) => (row.version ? `v${row.version}` : "");
const stepsLabel = (row: WorkflowRow) => `${row.steps} ${row.steps === 1 ? "step" : "steps"}`;
const lastAt = (row: WorkflowRow) => (row.last ? Date.parse(row.last.created_at) : 0);
const publishedAt = (row: WorkflowRow) => (row.published ? Date.parse(row.published) : 0);

const columns: DataTableColumn<WorkflowRow>[] = [
  { id: "workflow", label: "Workflow", fixed: true, width: "auto", sort: (row) => row.name },
  { id: "enabled", label: "Enabled", fixed: true, width: "5.5rem" },
  { id: "starts", label: "Starts from", fixed: true, width: "10rem" },
  { id: "steps", label: "Steps", width: "6rem", class: "tabular-nums", sort: (row) => row.steps },
  { id: "last", label: "Last run", width: "9rem", sort: lastAt },
  { id: "runs", label: "Runs", width: "8rem" },
  { id: "published", label: "Published", width: "10rem", sort: publishedAt },
];

const actionError = ref("");

// A copy starts as a draft under a free name, so nothing is published until it is.
async function copy(row: WorkflowRow): Promise<void> {
  try {
    actionError.value = "";
    const taken = new Set([...(await api.workflowSummaries()).map((w) => w.name), ...(await api.workflowDrafts()).drafts.map((d) => d.name)]);
    let next = `${row.name}-copy`;
    for (let n = 2; taken.has(next); n++) next = `${row.name}-copy-${n}`;
    const draft = await api.workflowDraft(row.id);
    const body = draft?.body ?? (await api.workflow(row.id)).body;
    const { id } = await api.createWorkflow(next);
    await api.putWorkflowDraft(id, body, 0);
    open(id);
  } catch (cause) {
    actionError.value = describeError(cause, errors.common.unknown);
  }
}

async function setEnabled(row: WorkflowRow, enabled: boolean): Promise<void> {
  try {
    actionError.value = "";
    await api.setWorkflowEnabled(row.id, enabled);
  } catch (cause) {
    actionError.value = describeError(cause, errors.common.unknown);
  }
  await reload();
}

// Deleting a workflow discards its draft too.
const deleting = ref<WorkflowRow | null>(null);
async function remove(row: WorkflowRow): Promise<void> {
  try {
    actionError.value = "";
    await api.deleteWorkflow(row.id);
    deleting.value = null;
  } catch (cause) {
    actionError.value = describeError(cause, errors.common.unknown);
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
    await api.putWorkflowDraft(id, STARTER_WORKFLOW_SCRIPT, 0);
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
      <Button size="sm" @click="creating = true"><Plus data-icon="inline-start" />New workflow</Button>
    </PageHeader>

    <ReadError v-if="error" class="mb-4" :message="error" retry-label="Retry" @retry="reload" />
    <ActionError v-if="actionError" :message="actionError" class="mb-2" />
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

    <DataTable
      v-else-if="wide && rows.length"
      :columns="columns"
      :rows="rows"
      :row-key="(row) => row.id"
      :row-link="(row) => `/workflows/${row.id}`"
      :row-label="(row) => row.name"
      storage-key="workflows"
    >
      <template #cell-workflow="{ row }">
        <span class="block min-w-0">
          <span class="font-medium">{{ row.name }}</span>
          <span class="ml-1.5 text-caption text-fg-subtle">{{ versionLabel(row) }}</span>
          <Badge v-if="row.draft" variant="outline" class="ml-1.5">Draft</Badge>
          <span v-if="row.description" class="block truncate text-caption text-fg-muted">{{ row.description }}</span>
        </span>
      </template>
      <template #cell-enabled="{ row }">
        <Switch v-if="row.version" size="sm" :model-value="row.enabled" :aria-label="`${row.name} enabled`" @click.stop @keydown.stop @update:model-value="setEnabled(row, $event)" />
      </template>
      <template #cell-starts="{ row }">
        <span v-if="startsText(row)" class="flex min-w-0 items-center gap-1.5">
          <span class="truncate">{{ startsText(row) }}</span>
          <Badge v-if="startsMore(row).length" variant="secondary" :title="startsMore(row).join('\n')">+{{ startsMore(row).length }}</Badge>
        </span>
        <span v-else-if="triggersKnown" class="text-fg-subtle">Manual</span>
      </template>
      <template #cell-steps="{ row }">{{ row.steps }}</template>
      <template #cell-last="{ row }">
        <WorkflowLastRun :to="lastTo(row)" :state="row.last?.state" :tone="row.last && stateTone(row.last.state)" :at="row.last?.created_at" :running="row.running" :known="runsKnown" />
      </template>
      <template #cell-runs="{ row }">
        <WorkflowDelivery :counts="{ completed: row.succeeded }" :runs="row.runs" />
      </template>
      <template #cell-published="{ row }">
        <span class="flex flex-col gap-0.5"><Timestamp :at="row.published" class="whitespace-nowrap" /><UserReference v-if="row.by" :id="row.by" class="truncate text-caption" /></span>
      </template>
      <template #actions="{ row }">
        <WorkflowRowActions :id="row.id" :name="row.name" :inputs="row.inputs" :published="!!row.version" :enabled="row.enabled" @runs="openRuns(row.name)" @duplicate="copy(row)" @delete="deleting = row" />
      </template>
      <template #menu="{ row }">
        <ContextMenuItem v-if="row.version" @select="openRuns(row.name)"><ListChecks />Open runs</ContextMenuItem>
        <ContextMenuItem @select="copy(row)"><Copy />Duplicate</ContextMenuItem>
        <ContextMenuItem variant="destructive" @select="deleting = row"><Trash2 />{{ row.version ? "Delete" : "Discard" }}</ContextMenuItem>
      </template>
    </DataTable>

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
                <WorkflowRowActions :id="row.id" :name="row.name" :inputs="row.inputs" :published="!!row.version" :enabled="row.enabled" :class="row.version ? '' : 'ml-auto'" @runs="openRuns(row.name)" @duplicate="copy(row)" @delete="deleting = row" />
              </div>
              <p v-if="row.description" class="truncate text-caption text-fg-muted">{{ row.description }}</p>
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

    <p v-if="more" class="mt-2 text-caption text-fg-muted">Showing {{ rows.length }} workflows; more exist, and sorting covers only these.</p>
    <Button v-if="more" variant="outline" size="sm" class="mt-2" :disabled="loadingMore" @click="loadMore">
      {{ loadingMore ? "Loading…" : "Load more" }}
    </Button>

    <Dialog v-model:open="creating" @update:open="(now) => { if (now) { name = ''; createError = ''; } }">
      <DialogContent class="sm:max-w-md">
        <DialogHeader><DialogTitle>New workflow</DialogTitle></DialogHeader>
        <form id="new-workflow" class="flex min-h-0 flex-col gap-3" @submit.prevent="create">
          <Input v-model="name" aria-label="Name" placeholder="Name" pattern="[a-z0-9]+([.\-][a-z0-9]+)*" required />
          <ActionError v-if="createError" :message="createError" class="text-caption text-danger" />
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
          <Button variant="destructive" @click="deleting && remove(deleting)">{{ deleting?.version ? "Delete" : "Discard" }}</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>
