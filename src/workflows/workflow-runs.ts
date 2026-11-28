import { computed, onScopeDispose, ref, shallowRef, watch, type Ref } from "vue";

import { api, describeError, type Run, type RunStage, type RunTrail } from "@/lib/api";
import { errors } from "@/copy/errors";
import { keepRows, keepValue } from "@/lib/keep-unchanged";
import { useLiveResource } from "@/stores/session";
import type { StageRun } from "./workflow-graph";

/** A run of one workflow, as the canvas picker and the Runs view list it. */
export interface WorkflowRun {
  id: string;
  status: string;
  created_at: string;
  version: number;
  /** "test" for a test run of a draft, which changes nothing. */
  source: "test" | "run";
  error?: string;
  detail?: string;
  /** The document the run executes, once the run has been read. */
  workflow_definition_yaml?: string;
}

/** Whether a run is still working, so its stages keep changing. */
function going(state: string): boolean {
  return ["queued", "running", "waiting", "waiting_approval"].includes(state);
}

// The runs the canvas picker and the Runs view share.
const RECENT_RUNS = 50;

const STAGE_STATUS: Record<RunStage["state"], string | undefined> = {
  pending: undefined,
  running: "running",
  waiting: "running",
  succeeded: "ok",
  failed: "failed",
  skipped: "skipped",
  cancelled: "interrupted",
};

/** What the canvas draws on a step: the stages a run has reached, in the
 * vocabulary the step cards use. */
export function stageRuns(stages: RunStage[]): StageRun[] {
  return stages.flatMap((stage) => {
    const status = STAGE_STATUS[stage.state];
    if (!status) return [];
    const run: StageRun = { name: stage.name, status, started_at: stage.started_at, finished_at: stage.ended_at, error: stage.error };
    if (stage.started_at && stage.ended_at) run.duration_ms = Date.parse(stage.ended_at) - Date.parse(stage.started_at);
    return [run];
  });
}

function workflowRun(run: Run): WorkflowRun {
  return {
    id: run.id,
    status: run.state,
    created_at: run.created_at,
    version: run.workflow_version,
    source: run.dry ? "test" : "run",
    error: run.error,
    detail: run.detail,
  };
}

/**
 * The recent runs of one workflow and the step states of the one being
 * watched, kept current while it goes on. The newest run is watched until the
 * operator picks another, and a test run started here is watched too.
 */
export function useWorkflowRuns(workflow: Ref<string>) {
  const listed = shallowRef<WorkflowRun[]>([]);
  // Test runs aren't listed with the workflow's runs, so the ones watched from
  // this editor are kept here, newest first.
  const tested = shallowRef<WorkflowRun[]>([]);
  const runs = computed(() => [...tested.value, ...listed.value]);
  const watched = ref("");
  const trail = shallowRef<RunTrail>();
  let picked = false;
  // A run started here is watched before the list has it.
  const followed = new Set<string>();
  const error = ref("");
  const loading = ref(false);
  let requestNumber = 0;

  async function loadRuns(): Promise<void> {
    const requested = workflow.value;
    const request = ++requestNumber;
    loading.value = true;
    try {
      const page = requested ? await api.runs(RECENT_RUNS, requested) : [];
      if (workflow.value !== requested || request !== requestNumber) return;
      const own = page.map(workflowRun);
      listed.value = keepRows(listed.value, own);
      error.value = "";
      if (!picked || (watched.value && !followed.has(watched.value) && !runs.value.some((run) => run.id === watched.value))) watched.value = runs.value[0]?.id ?? "";
    } catch (cause) {
      if (workflow.value === requested && request === requestNumber) error.value = describeError(cause, errors.common.unknown);
    } finally {
      if (request === requestNumber) loading.value = false;
    }
  }

  // A failed read of the watched run is an error, not a canvas with no run states.
  const stagesError = ref("");

  async function loadTrail(): Promise<void> {
    const requested = watched.value;
    if (!requested) {
      trail.value = undefined;
      stagesError.value = "";
      return;
    }
    try {
      const next = await api.run(requested);
      if (watched.value !== requested) return;
      // A refresh that changed nothing must not redraw the canvas, which would
      // close any menu open on it.
      trail.value = keepValue(trail.value, next);
      if (next.run.dry) tested.value = keepRows(tested.value, [workflowRun(next.run), ...tested.value.filter((run) => run.id !== next.run.id)]);
      stagesError.value = "";
    } catch (cause) {
      if (watched.value === requested) stagesError.value = describeError(cause, errors.workflows.runs.stagesNotLoaded);
    }
  }

  function pick(id: string): void {
    picked = true;
    watched.value = id;
  }

  async function refresh(): Promise<void> {
    await Promise.all([loadRuns(), loadTrail()]);
  }

  watch(
    workflow,
    () => {
      picked = false;
      listed.value = [];
      tested.value = [];
      followed.clear();
      watched.value = "";
      trail.value = undefined;
      error.value = "";
      void refresh();
    },
    { immediate: true },
  );
  watch(watched, () => {
    trail.value = undefined;
    void loadTrail();
  });
  useLiveResource(null, () => void refresh(), 1000);
  const timer = setInterval(() => {
    if (!document.hidden && trail.value && going(trail.value.run.state)) void refresh();
  }, 1500);
  onScopeDispose(() => clearInterval(timer));

  const stages = computed(() => (trail.value && trail.value.run.id === watched.value ? stageRuns(trail.value.stages) : []));
  const watchedRun = computed<WorkflowRun | undefined>(() => {
    const read = trail.value && trail.value.run.id === watched.value ? trail.value : undefined;
    const listed = runs.value.find((run) => run.id === watched.value);
    if (read) return { ...workflowRun(read.run), workflow_definition_yaml: read.definition ?? "" };
    return listed;
  });

  /** Watches a run that has just started, test run or live. */
  async function follow(id: string): Promise<void> {
    picked = true;
    followed.add(id);
    watched.value = id;
    await refresh();
  }

  return { runs, error, loading, watched, watchedRun, trail, stages, stagesError, pick, follow, refresh };
}
