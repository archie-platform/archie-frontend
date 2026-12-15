<script setup lang="ts">
import ActionError from "@/components/ui/action-error/ActionError.vue";
import { Alert, AlertDescription } from "@/components/ui/alert";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { ChevronRight, Copy, ExternalLink, Pencil, RotateCcw, Square, Trash2 } from "@lucide/vue";
import { isSending, setTurnHooks } from "@/chat/state";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { MoreMenu } from "@/components/ui/more-menu";
import { Spinner } from "@/components/ui/spinner";
import { StatusDot } from "@/components/ui/status-dot";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { Timestamp } from "@/components/ui/timestamp";
import OptionSelect from "@/components/OptionSelect.vue";
import { errors } from "@/copy/errors";
import { api, describeError, type WorkflowStats } from "@/lib/api";
import { ago, duration } from "@/lib/format";
import { stateLabel, stateTone } from "@/runs/state";
import { STARTER_WORKFLOW_SCRIPT, useWorkflowsStore } from "@/stores/workflows";
import RunWorkflowButton from "./RunWorkflowButton.vue";
import StepRun from "./StepRun.vue";
import WorkflowHistory from "./WorkflowHistory.vue";
import WorkflowMetadata from "./WorkflowMetadata.vue";
import WorkflowRuns from "./WorkflowRuns.vue";
import WorkflowScript from "./WorkflowScript.vue";
import { stepIcon } from "./step-icons";
import { revisionOfRun, useWorkflowHistory, type WorkflowRevision } from "./workflow-revisions";
import { useWorkflowRuns } from "./workflow-runs";

const workflows = useWorkflowsStore();
const state = computed(() => workflows.state);
const collection = computed(() => workflows.collection);
const selected = defineModel<string>("selected", { required: true });
const emit = defineEmits<{ duplicate: [id: string]; deleted: [] }>();
const props = defineProps<{ stats?: WorkflowStats }>();

const id = ref("");
const script = ref("");
const loadedBody = ref("");
const localError = ref("");

const { runs, error: runsError, loading: runsLoading, watched, watchedRun, trail, stages, stagesError, pick, follow, refresh } =
  useWorkflowRuns(selected);

const openStages = ref<Set<string>>(new Set());
function toggleStage(name: string): void {
  const next = new Set(openStages.value);
  if (next.has(name)) next.delete(name);
  else next.add(name);
  openStages.value = next;
}
watch(watched, () => {
  openStages.value = new Set();
  restartError.value = "";
});

// A parked or ended run restarts at a stage, keeping the results of the stages
// before it.
const restartable = computed(
  () => ["parked", "failed", "succeeded", "declined"].includes(watchedRun.value?.status ?? "") && !trail.value?.run.dry,
);
const restarting = ref(false);
const restartError = ref("");
async function restartFrom(from: string): Promise<void> {
  restartError.value = "";
  restarting.value = true;
  try {
    await api.retryRun(watched.value, from);
    await refresh();
  } catch (err) {
    restartError.value = errors.workflows.editor.restartFailed(watched.value, from, describeError(err, errors.common.unknown));
  } finally {
    restarting.value = false;
  }
}

const cancelling = computed(() => ["queued", "running", "waiting", "waiting_approval"].includes(watchedRun.value?.status ?? ""));
async function cancelWatched(): Promise<void> {
  restartError.value = "";
  try {
    await api.cancelRun(watched.value);
    await refresh();
  } catch (err) {
    restartError.value = describeError(err, errors.common.unknown);
  }
}

const entriesOf = (step: string) => (trail.value?.entries ?? []).filter((entry) => entry.step === step);

const storedEntry = computed(() => collection.value.definitions.find((entry) => entry.id === selected.value));
const published = computed(() => storedEntry.value?.version ?? 0);
const { revisions, error: historyError, loaded: historyLoaded, reload: reloadHistory } = useWorkflowHistory(selected, published);
const historyRevision = ref(0);

function runRevision(run?: { workflow_definition?: string; created_at?: string }): WorkflowRevision | undefined {
  return run ? revisionOfRun(revisions.value, run.workflow_definition, run.created_at) : undefined;
}
const watchedRevision = computed(() => runRevision(watchedRun.value));
function openRevision(version: number): void {
  historyRevision.value = version;
  view.value = "history";
}

// A restored version becomes the draft: nothing runs it until Publish.
const pendingRestore = ref<string | null>(null);
function restoreRevision(restored: string): void {
  if (archieWorking.value) return;
  if (dirty.value) pendingRestore.value = restored;
  else applyRestore(restored);
}
function applyRestore(restored: string): void {
  pendingRestore.value = null;
  script.value = restored;
  view.value = "script";
}

// The stored draft of the open workflow as this editor last saw it.
const seenDraft = ref<string | undefined>();
const draftConflict = ref(false);
const loadedVersion = ref(0);
let removed = false;

function load(value: string): void {
  removed = false;
  const entry = collection.value.definitions.find((candidate) => candidate.id === value);
  id.value = entry?.id ?? value;
  seenDraft.value = workflows.drafts.find((draft) => draft.id === value)?.body;
  draftConflict.value = false;
  loadedVersion.value = entry?.version ?? 0;
  loadedBody.value = seenDraft.value ?? entry?.body ?? STARTER_WORKFLOW_SCRIPT;
  script.value = loadedBody.value;
  localError.value = "";
  workflows.clearErrors();
}

watch(selected, load, { immediate: true });
watch([collection, () => workflows.drafts], () => {
  if (removed) return;
  const incoming =
    workflows.drafts.find((draft) => draft.id === selected.value) ??
    collection.value.definitions.find((entry) => entry.id === selected.value);
  if (incoming && script.value === loadedBody.value && incoming.body !== loadedBody.value) load(selected.value);
});

let pending: ReturnType<typeof setTimeout> | undefined;
async function writeDraft(target: string, next: string | undefined, force = false): Promise<boolean> {
  const storedDraft = workflows.drafts.find((draft) => draft.id === target)?.body;
  if (!force && target === selected.value && storedDraft !== seenDraft.value) {
    draftConflict.value = true;
    return false;
  }
  if (force) await workflows.reloadDrafts();
  if (await workflows.putDraft(target, next)) {
    if (target === selected.value) {
      seenDraft.value = next;
      draftConflict.value = false;
    }
    return true;
  }
  if (workflows.draftState.conflict && target === selected.value) draftConflict.value = true;
  return false;
}

async function persistDraft(target: string, value: string, force = false): Promise<void> {
  if (!target || removed) return;
  const publishedBody = collection.value.definitions.find((entry) => entry.id === target)?.body ?? "";
  const current = workflows.drafts.find((draft) => draft.id === target)?.body;
  const next = value === publishedBody ? undefined : value;
  if (next === current) {
    if (target === selected.value) seenDraft.value = current;
    return;
  }
  if (await writeDraft(target, next, force)) {
    if (target === selected.value && value === script.value) loadedBody.value = value;
  } else if (target === selected.value && !draftConflict.value) {
    localError.value = workflows.draftState.error || errors.workflows.editor.draftNotSaved;
  }
}

let unsaved: { target: string; value: string } | undefined;
watch(script, (value) => {
  localError.value = "";
  workflows.clearErrors();
  clearTimeout(pending);
  if (unsaved && unsaved.target !== selected.value) void persistDraft(unsaved.target, unsaved.value);
  const edit = (unsaved = { target: selected.value, value });
  pending = setTimeout(() => {
    unsaved = undefined;
    void persistDraft(edit.target, edit.value);
  }, 800);
});
onMounted(() => setTurnHooks({ before: flushDraft, after: () => void takeProposal() }));
onBeforeUnmount(() => {
  setTurnHooks({});
  clearTimeout(pending);
  void persistDraft(selected.value, script.value);
});

async function dropDraft(target: string): Promise<boolean> {
  clearTimeout(pending);
  unsaved = undefined;
  return writeDraft(target, undefined);
}

function loadLatestDraft(): void {
  load(selected.value);
}
function keepMyDraft(): void {
  void persistDraft(selected.value, script.value, true);
}

const archieWorking = isSending;
async function flushDraft(): Promise<void> {
  clearTimeout(pending);
  unsaved = undefined;
  await persistDraft(selected.value, script.value);
}

async function saveDraft(): Promise<boolean> {
  await flushDraft();
  return workflows.drafts.find((draft) => draft.id === selected.value)?.body === script.value;
}

const enabled = computed(() => storedEntry.value?.enabled ?? true);

async function takeProposal(): Promise<void> {
  await workflows.reloadDrafts();
  const draft = workflows.drafts.find((entry) => entry.id === selected.value)?.body;
  if (draft === undefined || draft === script.value) return;
  clearTimeout(pending);
  unsaved = undefined;
  load(selected.value);
}

async function restorePublished(): Promise<void> {
  if (await dropDraft(selected.value)) load(selected.value);
  else if (!draftConflict.value) localError.value = workflows.draftState.error || errors.workflows.editor.draftNotSaved;
}

async function publish(): Promise<void> {
  if (publishBlocked.value || state.value.saving) return;
  localError.value = "";
  clearTimeout(pending);
  unsaved = undefined;
  if (await workflows.publish(selected.value, script.value, loadedVersion.value)) {
    loadedBody.value = script.value;
    seenDraft.value = undefined;
    draftConflict.value = false;
    loadedVersion.value =
      workflows.collection.definitions.find((entry) => entry.id === selected.value)?.version ?? loadedVersion.value;
  }
}

const runOpen = defineModel<boolean>("runOpen", { default: false });
const confirmDelete = ref(false);
const renaming = ref(false);
const newName = ref("");
const renameError = ref("");
function startRename(): void {
  newName.value = name.value;
  renameError.value = "";
  renaming.value = true;
}
async function rename(): Promise<void> {
  try {
    await api.renameWorkflow(selected.value, newName.value.trim());
    await Promise.all([workflows.load(), workflows.reloadDrafts()]);
    renaming.value = false;
  } catch (cause) {
    renameError.value = describeError(cause, errors.common.unknown);
  }
}

const confirmDiscard = ref(false);
async function remove(): Promise<void> {
  if (!selected.value) return;
  clearTimeout(pending);
  unsaved = undefined;
  removed = true;
  const done = await workflows.remove(selected.value);
  if (!done) removed = false;
  else emit("deleted");
}

const primitivesMissing = computed(() => !!workflows.state.resource && !workflows.primitives.length);
const name = computed(
  () =>
    storedEntry.value?.name ??
    workflows.drafts.find((draft) => draft.id === selected.value)?.name ??
    "",
);
const stored = computed(() => storedEntry.value?.body);
const dirty = computed(() => script.value !== (stored.value ?? ""));
const publishBlocked = computed(() => (archieWorking.value ? "Archie is editing" : !dirty.value ? "No changes" : undefined));
const view = defineModel<string>("view", { default: "script" });

const errorLines = computed(() =>
  state.value.validationErrors
    .map((err) => {
      const m = err.location ? /^line (\d+)$/.exec(err.location) : null;
      return m ? Number(m[1]) : 0;
    })
    .filter((n) => n > 0),
);

const runOptions = computed(() =>
  runs.value.map((run) => ({
    value: String(run.id),
    label: [
      run.source === "test" ? "Test" : `Run ${run.id.slice(0, 8)}`,
      run.status && stateLabel(run.status),
      run.created_at ? ago(run.created_at) : "",
    ]
      .filter(Boolean)
      .join(" · "),
  })),
);

function pickRun(next: string): void {
  pick(next);
  if (next && view.value !== "run") view.value = "run";
}

function stageDuration(ms?: number): string {
  return ms != null ? duration(ms) : "";
}
</script>

<template>
  <div class="space-y-4 max-md:flex max-md:min-h-0 max-md:flex-1 max-md:flex-col">
    <Tabs v-model="view" class="space-y-1.5 max-md:min-h-0 max-md:flex-1">
      <div class="workflow-editor-toolbar flex shrink-0 flex-wrap items-center gap-2 max-sm:grid max-sm:grid-cols-[1fr_auto]">
        <div v-if="$slots.title" class="flex min-w-0 shrink items-center gap-2 max-lg:hidden"><slot name="title" /></div>
        <TabsList class="shrink-0 justify-start">
          <TabsTrigger value="script">Script</TabsTrigger>
          <TabsTrigger v-if="runs.length || watched" value="run">Run</TabsTrigger>
          <TabsTrigger value="history">History</TabsTrigger>
          <TabsTrigger v-if="stored !== undefined" value="runs">
            Runs <span v-if="runs.length" class="ml-1 font-mono text-caption text-fg-subtle">{{ runs.length }}</span>
          </TabsTrigger>
        </TabsList>
        <div
          role="group"
          aria-label="Runs"
          class="workflow-run-actions ml-auto flex min-w-0 items-center gap-1 max-sm:col-span-2 max-sm:row-start-2 max-sm:ml-0"
        >
          <div v-if="view !== 'runs'" class="shrink-0">
            <RunWorkflowButton
              v-model:open="runOpen"
              :workflow="selected"
              :name="storedEntry?.name ?? selected"
              :inputs="storedEntry?.inputs"
              :dirty="dirty || stored === undefined"
              :test="dirty || stored === undefined"
              :prepare="saveDraft"
              :disabled="archieWorking || (!dirty && stored !== undefined && !enabled)"
              :disabled-reason="archieWorking ? 'Archie is editing' : 'Disabled'"
              @started="(runId) => { view = 'run'; void follow(runId); }"
            />
          </div>
          <div v-if="runs.length && (view === 'script' || view === 'run')" class="flex min-w-0 items-center gap-1 max-sm:flex-1">
            <OptionSelect
              :key="`${watched}/${watchedRun?.status}`"
              :model-value="watched"
              :options="runOptions"
              aria-label="Watched run"
              class="min-w-32 max-w-56 max-sm:w-full *:data-[slot=select-value]:block *:data-[slot=select-value]:truncate"
              @update:model-value="pickRun"
            />
            <Badge v-if="watchedRun?.source === 'test'" variant="outline" class="shrink-0">Test</Badge>
          </div>
        </div>
        <div
          role="group"
          aria-label="Edit"
          class="workflow-edit-actions flex min-w-0 items-center gap-1 border-l pl-2 max-sm:col-start-2 max-sm:row-start-1"
        >
          <slot name="toolbar" />
          <span v-if="dirty && view !== 'runs'" class="shrink-0" :title="publishBlocked">
            <Button
              type="button"
              size="sm"
              class="disabled:bg-muted disabled:text-fg-muted disabled:opacity-100"
              :disabled="state.saving || !!publishBlocked"
              @click="publish"
            >
              <Spinner v-if="state.saving" data-icon="inline-start" />Publish
            </Button>
          </span>
          <MoreMenu label="Workflow actions">
            <DropdownMenuItem v-if="watchedRun" as-child>
              <RouterLink :to="`/runs/${watchedRun.id}`"><ExternalLink />Open run</RouterLink>
            </DropdownMenuItem>
            <DropdownMenuItem v-if="cancelling" @select="cancelWatched"><Square />Cancel run</DropdownMenuItem>
            <DropdownMenuItem v-if="watchedRevision" @select="openRevision(watchedRevision.version)">
              Version {{ watchedRevision.version }}
            </DropdownMenuItem>
            <DropdownMenuItem v-if="dirty" :disabled="archieWorking" @select="confirmDiscard = true">
              <RotateCcw />Discard changes
            </DropdownMenuItem>
            <DropdownMenuItem @select="startRename"><Pencil />Rename</DropdownMenuItem>
            <DropdownMenuItem v-if="stored !== undefined" @select="emit('duplicate', selected)"><Copy />Duplicate</DropdownMenuItem>
            <DropdownMenuItem variant="destructive" @select="confirmDelete = true">
              <Trash2 />{{ stored === undefined ? "Discard workflow" : "Delete workflow" }}
            </DropdownMenuItem>
          </MoreMenu>
        </div>
      </div>

      <p v-if="runsLoading && !runs.length" class="flex items-center gap-2 text-caption text-fg-muted"><Spinner />Loading recent runs…</p>
      <div v-else-if="runsError" class="text-label text-danger" role="alert">
        <p>{{ errors.workflows.editor.recentRunsNotLoaded(runsError) }}</p>
        <Button type="button" variant="outline" size="sm" @click="refresh">Retry runs</Button>
      </div>

      <Alert v-if="primitivesMissing" variant="destructive">
        <AlertDescription>{{ errors.workflows.editor.primitivesUnavailable }}</AlertDescription>
      </Alert>
      <Alert v-if="draftConflict" variant="destructive">
        <AlertDescription class="flex flex-wrap items-center justify-between gap-2">
          {{ errors.workflows.editor.draftChangedElsewhere }}
          <span class="flex gap-2">
            <Button type="button" variant="outline" size="sm" @click="loadLatestDraft">Load latest</Button>
            <Button type="button" variant="outline" size="sm" @click="keepMyDraft">Replace with mine</Button>
          </span>
        </AlertDescription>
      </Alert>
      <Alert v-else-if="localError || workflows.draftState.error || state.error" variant="destructive">
        <AlertDescription class="space-y-2">
          <p>{{ localError || workflows.draftState.error || state.error }}</p>
          <ul v-if="state.validationErrors.length" class="list-disc space-y-0.5 pl-4 text-caption">
            <li v-for="(err, idx) in state.validationErrors" :key="idx">
              <span v-if="err.location" class="font-mono font-medium">{{ err.location }}: </span>{{ err.message }}
            </li>
          </ul>
        </AlertDescription>
      </Alert>

      <TabsContent value="script" force-mount class="data-[state=inactive]:hidden max-md:min-h-0 max-md:flex-1 max-md:overflow-y-auto">
        <div class="grid gap-4 lg:grid-cols-[minmax(0,1fr)_22rem]">
          <WorkflowScript v-model="script" :readonly="archieWorking" :error-lines="errorLines" class="min-h-[28rem]" />
          <WorkflowMetadata
            :workflow="selected"
            :definition="storedEntry"
            :dirty="dirty"
            :primitives="workflows.primitives"
            :declarations="workflows.declarations"
          />
        </div>
      </TabsContent>

      <TabsContent value="run" class="space-y-3 max-md:min-h-0 max-md:overflow-y-auto">
        <div v-if="stagesError" class="text-label text-danger" role="alert">
          <p>{{ errors.workflows.editor.watchedStagesNotLoaded(stagesError) }}</p>
          <Button type="button" variant="outline" size="sm" @click="refresh">Retry</Button>
        </div>
        <Alert v-if="restartError" variant="destructive">
          <AlertDescription>{{ restartError }}</AlertDescription>
        </Alert>
        <div v-if="watchedRun" class="flex flex-wrap items-center gap-2 rounded-lg border border-border bg-card px-4 py-3">
          <Badge :variant="stateTone(watchedRun.status)">{{ stateLabel(watchedRun.status) }}</Badge>
          <Badge v-if="watchedRun.source === 'test'" variant="outline">Test</Badge>
          <span v-else class="font-mono text-caption text-fg-subtle">v{{ watchedRun.version }}</span>
          <Timestamp :at="watchedRun.created_at" class="text-caption text-fg-muted" />
          <p v-if="watchedRun.detail || watchedRun.error" class="basis-full text-label" :class="watchedRun.error ? 'text-danger' : 'text-fg-muted'">
            {{ watchedRun.error || watchedRun.detail }}
          </p>
        </div>
        <Empty v-if="!stages.length && !stagesError">
          <EmptyHeader><EmptyTitle>No stages recorded yet</EmptyTitle></EmptyHeader>
        </Empty>
        <ol v-else class="divide-y divide-border rounded-lg border border-border bg-card" aria-label="Run stages">
          <li v-for="(stage, index) in stages" :key="`${stage.name}-${index}`" class="px-4 py-3">
            <Collapsible :open="openStages.has(stage.name)" @update:open="toggleStage(stage.name)">
              <div class="flex flex-wrap items-center gap-2">
                <CollapsibleTrigger as-child>
                  <Button type="button" variant="ghost" size="sm" class="group -ml-2 px-2">
                    <ChevronRight class="size-4 transition-transform group-data-[state=open]/button:rotate-90" />
                    <StatusDot :tone="stateTone(stage.state)" :live="stage.state === 'running'" />
                    <component :is="stepIcon(stage.type)" class="size-4 text-fg-muted" />
                    <span class="font-mono text-label font-medium">{{ stage.name }}</span>
                    <Badge variant="outline" class="font-mono">{{ stage.type }}</Badge>
                    <Badge :variant="stateTone(stage.state)">{{ stateLabel(stage.state) }}</Badge>
                  </Button>
                </CollapsibleTrigger>
                <span v-if="stageDuration(stage.duration_ms)" class="text-caption text-fg-muted tabular-nums">
                  {{ stageDuration(stage.duration_ms) }}
                </span>
                <Timestamp v-if="stage.started_at" class="text-caption text-fg-subtle" :at="stage.started_at" />
                <Button
                  v-if="restartable"
                  type="button"
                  size="sm"
                  variant="outline"
                  class="ml-auto"
                  :disabled="restarting"
                  @click="restartFrom(stage.name)"
                >
                  <RotateCcw data-icon="inline-start" />
                  {{ index === stages.length - 1 ? "Resume from here" : "Re-run from here" }}
                </Button>
              </div>
              <p v-if="stage.target" class="mt-1 text-caption text-fg-muted">
                <span class="capitalize">{{ stage.target.kind }}</span> · <span class="font-mono">{{ stage.target.id }}</span>
              </p>
              <p v-if="stage.summary" class="mt-1 whitespace-pre-wrap text-label text-fg-muted">{{ stage.summary }}</p>
              <p v-if="stage.error" class="mt-1 text-caption text-danger">{{ stage.error }}</p>
              <CollapsibleContent class="mt-3 border-t border-border pt-3">
                <StepRun :stage="stage" :entries="entriesOf(stage.name)" />
              </CollapsibleContent>
            </Collapsible>
          </li>
        </ol>
      </TabsContent>

      <TabsContent value="history" class="max-md:min-h-0 max-md:overflow-y-auto">
        <WorkflowHistory
          v-model:selected="historyRevision"
          :revisions="revisions"
          v-model:current="script"
          :error="historyError"
          :loaded="historyLoaded"
          :locked="archieWorking"
          @restore="restoreRevision"
          @retry="reloadHistory"
        />
      </TabsContent>

      <TabsContent value="runs" class="max-md:min-h-0 max-md:overflow-y-auto">
        <WorkflowRuns :runs="runs" :loading="runsLoading" :error="runsError" :stats="props.stats" @retry="refresh" />
      </TabsContent>
    </Tabs>

    <AlertDialog v-model:open="confirmDiscard">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Discard the unpublished changes to {{ name }}?</AlertDialogTitle>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" :disabled="archieWorking" @click="restorePublished">Discard</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    <AlertDialog :open="pendingRestore !== null" @update:open="(value: boolean) => { if (!value) pendingRestore = null; }">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Replace the unpublished changes with this version?</AlertDialogTitle>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <Button :disabled="archieWorking" @click="pendingRestore && applyRestore(pendingRestore)">Replace</Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
    <Dialog v-model:open="renaming">
      <DialogContent class="sm:max-w-md">
        <DialogHeader><DialogTitle>Rename {{ name }}</DialogTitle></DialogHeader>
        <form id="rename-workflow" class="flex flex-col gap-3" @submit.prevent="rename">
          <Input v-model="newName" aria-label="Name" placeholder="Name" pattern="[a-z0-9]+([.\-][a-z0-9]+)*" required />
          <ActionError v-if="renameError" :message="renameError" class="text-caption text-danger" />
        </form>
        <DialogFooter>
          <Button type="submit" form="rename-workflow" :disabled="!newName.trim() || newName.trim() === name">Rename</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
    <AlertDialog v-model:open="confirmDelete">
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{{ stored === undefined ? "Discard" : "Delete" }} the {{ name }} workflow?</AlertDialogTitle>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" @click="remove">{{ stored === undefined ? "Discard" : "Delete" }}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  </div>
</template>

<style scoped>
@media (max-width: 360px) {
  .workflow-editor-toolbar {
    grid-template-columns: minmax(0, 1fr);
  }
  .workflow-editor-toolbar > .workflow-edit-actions {
    grid-area: 2 / 1;
    justify-content: flex-end;
  }
  .workflow-editor-toolbar > .workflow-run-actions {
    grid-area: 3 / 1;
  }
}
</style>
