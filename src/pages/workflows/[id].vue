<script setup lang="ts">
definePage({
  name: "workflow",
  meta: {
    label: "Workflow",
    nav: false,
    navPath: "/workflows",
    section: "workflow_editor",
    layout: "canvas",
  },
});

import { computed, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import PageHeader from "@/base/PageHeader.vue";
import { Badge } from "@/components/ui/badge";
import ActionError from "@/components/ui/action-error/ActionError.vue";
import { ReadError } from "@/components/ui/read-error";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { errors } from "@/copy/errors";
import { api, describeError } from "@/lib/api";
import { useDetailName } from "@/lib/detail-name";
import { usePoll, useRead } from "@/lib/use-read";
import { useWorkflowsStore } from "@/stores/workflows";
import WorkflowEditor from "@/workflows/WorkflowEditor.vue";
import { startedBy } from "@/workflows/use-workflow-list";

/** One workflow on the canvas: edited as a draft, published as a version, and
 * watched while it runs. */
const route = useRoute("workflow");
const router = useRouter();
const workflows = useWorkflowsStore();
const stats = useRead(() => api.workflowStats());
const triggers = useRead(() => api.triggers());
const schedules = useRead(() => api.schedules());
function reload(): void {
  void stats.reload();
  void triggers.reload();
  void schedules.reload();
}
onMounted(reload);
usePoll(reload);

// The path holds the workflow's id; deleting it returns to the list.
const selected = computed({
  get: () => String(route.params.id ?? ""),
  set: (id: string) => void (id ? router.replace({ name: "workflow", params: { id }, query: route.query }) : router.replace({ name: "workflows" })),
});

// ?view= opens a tab and ?run= opens the run dialog; a link carries them once.
const VIEWS = ["script", "run", "history", "runs"];
const view = ref(VIEWS.includes(String(route.query.view)) ? String(route.query.view) : "script");
const runOpen = ref(route.query.run !== undefined);
onMounted(() => {
  if (route.query.run !== undefined) void router.replace({ query: { ...route.query, run: undefined } });
});

const stored = computed(() => workflows.collection.definitions.find((d) => d.id === selected.value));
const draft = computed(() => workflows.drafts.some((d) => d.id === selected.value));
const name = computed(() => stored.value?.name ?? workflows.drafts.find((d) => d.id === selected.value)?.name ?? "");
// The breadcrumb says the workflow's name, not the address it happens to have.
useDetailName(() => name.value);
const known = computed(() => !!stored.value || draft.value);
const loaded = computed(() => workflows.loadedId === selected.value && !!workflows.state.resource);
watch(selected, (id) => { if (id) void workflows.load(id); }, { immediate: true });
// A workflow that was open and is gone has been deleted: back to the list.
watch(known, (now, was) => {
  if (was && !now && loaded.value) selected.value = "";
});

const own = computed(() => (triggers.data.value ?? []).filter((t) => t.workflow_id === selected.value));
const ownSchedules = computed(() => (schedules.data.value ?? []).filter((s) => s.workflow_id === selected.value));
const starts = computed(() => [
  ...new Set([...own.value.map(startedBy), ...ownSchedules.value.map((s) => s.name)]),
]);
const startsText = computed(() => starts.value[0] ?? (triggers.data.value && schedules.data.value ? "Manual" : ""));
const startsMore = computed(() => starts.value.slice(1));

const actionError = ref("");

async function setEnabled(enabled: boolean): Promise<void> {
  try {
    actionError.value = "";
    await api.setWorkflowEnabled(selected.value, enabled);
    await workflows.load(selected.value);
  } catch (cause) {
    actionError.value = describeError(cause, errors.common.unknown);
  }
}

// A copy starts as a draft under a free name, so nothing is published until it is.
async function copy(id: string): Promise<void> {
  const source = workflows.drafts.find((d) => d.id === id)?.body ?? stored.value?.body;
  if (source === undefined) return;
  const taken = new Set([
    ...(await api.workflowSummaries()).map((w) => w.name),
    ...(await api.workflowDrafts()).drafts.map((d) => d.name),
  ]);
  let next = `${name.value}-copy`;
  for (let n = 2; taken.has(next); n++) next = `${name.value}-copy-${n}`;
  actionError.value = "";
  const created = await workflows.create(next, source);
  if (created) void router.push({ name: "workflow", params: { id: created } });
  else actionError.value = workflows.draftState.error || errors.workflows.editor.draftNotSaved;
}
</script>

<template>
  <div class="max-md:flex max-md:min-h-0 max-md:flex-1 max-md:flex-col">
    <!-- The editor draws its own title row; every other state keeps the page's h1 here. -->
    <PageHeader v-if="!loaded || !known" :title="name || 'Workflow'" />
    <ActionError v-if="workflows.error && loaded" :message="workflows.error" class="mb-4" />
    <ActionError v-if="actionError" :message="actionError" class="mb-4" />
    <ReadError v-if="workflows.error && !loaded" :message="workflows.error" retry-label="Retry" class="mb-4" @retry="workflows.load(selected)" />
    <p v-else-if="!loaded" class="flex items-center gap-2 text-label text-fg-muted"><Spinner />Loading workflow…</p>
    <Empty v-else-if="!known">
      <EmptyHeader>
        <EmptyTitle>Workflow not found</EmptyTitle>
      </EmptyHeader>
    </Empty>
    <!-- No card around the editor: the canvas draws its own frame. -->
    <div v-else class="min-w-0 max-md:flex max-md:h-full max-md:min-h-0 max-md:flex-col" role="region" aria-label="Workflow">
      <header class="mb-2 flex shrink-0 flex-wrap items-center gap-x-3 gap-y-0.5 lg:hidden">
        <h1 class="min-w-0 truncate text-title font-medium">{{ name }}</h1>
        <Switch v-if="stored" size="sm" :model-value="stored.enabled" :aria-label="`${name} enabled`" @update:model-value="setEnabled" />
        <Badge v-if="draft" variant="outline" class="shrink-0">Draft</Badge>
        <p v-if="startsText" class="flex min-w-0 basis-full items-center gap-1.5 text-caption text-fg-muted">
          <span class="truncate">{{ startsText }}</span>
          <Badge v-if="startsMore.length" variant="secondary" :title="startsMore.join('\n')">+{{ startsMore.length }}</Badge>
        </p>
      </header>
      <WorkflowEditor
        v-model:selected="selected"
        v-model:view="view"
        v-model:run-open="runOpen"
        :stats="stats.data.value?.find((s) => s.workflow_id === selected)"
        @duplicate="copy"
        @deleted="selected = ''"
      >
        <template #title>
          <h1 class="min-w-0 truncate text-title font-medium">{{ name }}</h1>
          <Switch v-if="stored" size="sm" :model-value="stored.enabled" :aria-label="`${name} enabled`" @update:model-value="setEnabled" />
          <Badge v-if="draft" variant="outline" class="shrink-0">Draft</Badge>
          <p v-if="startsText" class="flex min-w-0 max-w-64 items-center gap-1.5 text-caption text-fg-muted">
            <span class="truncate">{{ startsText }}</span>
            <Badge v-if="startsMore.length" variant="secondary" :title="startsMore.join('\n')">+{{ startsMore.length }}</Badge>
          </p>
        </template>
      </WorkflowEditor>
    </div>
  </div>
</template>
