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
import { toast } from "vue-sonner";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
import { workflowTriggers } from "@/workflows/workflow-triggers";

/** One workflow on the canvas: edited as a draft, published as a version, and
 * watched while it runs. */
const route = useRoute("workflow");
const router = useRouter();
const workflows = useWorkflowsStore();
const stats = useRead(() => api.workflowStats());
const triggers = useRead(() => api.triggers());
function reload(): void {
  void stats.reload();
  void triggers.reload();
}
onMounted(() => {
  void workflows.load();
  reload();
});
usePoll(reload);

// The path holds the workflow's id; deleting it returns to the list.
const selected = computed({
  get: () => String(route.params.id ?? ""),
  set: (id: string) => void (id ? router.replace({ name: "workflow", params: { id }, query: route.query }) : router.replace({ name: "workflows" })),
});

// ?view= opens a tab and ?run= opens the run dialog; a link carries them once.
const VIEWS = ["yaml", "history", "runs"];
const view = ref(VIEWS.includes(String(route.query.view)) ? String(route.query.view) : "canvas");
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
const loaded = computed(() => !!workflows.state.resource);
// A workflow that was open and is gone has been deleted: back to the list.
watch(known, (now, was) => {
  if (was && !now) selected.value = "";
});

const own = computed(() => (triggers.data.value ?? []).filter((t) => t.workflow_id === selected.value));
const starts = computed(() => [...new Set(own.value.map(startedBy))]);
const startsText = computed(() => starts.value[0] ?? (triggers.data.value ? "Manual" : ""));
const startsMore = computed(() => starts.value.slice(1));
const canvasTriggers = computed(() => workflowTriggers(triggers.data.value ?? [], selected.value));

async function setEnabled(enabled: boolean): Promise<void> {
  try {
    await api.setWorkflowEnabled(selected.value, enabled);
    await workflows.load();
  } catch (cause) {
    toast.error(describeError(cause, errors.common.unknown));
  }
}

// A copy starts as a draft under a free name, so nothing is published until it is.
async function copy(id: string): Promise<void> {
  const source = workflows.drafts.find((d) => d.id === id)?.yaml ?? stored.value?.yaml;
  if (source === undefined) return;
  const taken = new Set([...workflows.collection.definitions.map((d) => d.name), ...workflows.drafts.map((d) => d.name)]);
  let next = `${name.value}-copy`;
  for (let n = 2; taken.has(next); n++) next = `${name.value}-copy-${n}`;
  const created = await workflows.create(next, source);
  if (created) void router.push({ name: "workflow", params: { id: created } });
  else toast.error(workflows.draftState.error || errors.workflows.editor.draftNotSaved);
}
</script>

<template>
  <div class="max-md:flex max-md:min-h-0 max-md:flex-1 max-md:flex-col">
    <div v-if="workflows.error" class="mb-4 text-label text-danger" role="alert">
      <p>{{ workflows.error }}</p>
      <Button variant="outline" size="sm" @click="workflows.load">Retry</Button>
    </div>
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
        :triggers="canvasTriggers"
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
