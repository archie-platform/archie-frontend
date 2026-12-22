import { computed, onScopeDispose, ref, shallowRef, watch, type Ref } from "vue";

import { api, describeError, type Run, type RunStage, type RunTrail } from "@/lib/api";
import { errors } from "@/copy/errors";
import { keepRows, keepValue } from "@/lib/keep-unchanged";
import { LIST_PAGE_SIZE } from "@/lib/page-sizes";
import { useLiveResource } from "@/stores/session";

/** A run of one workflow, as the run picker and the Runs view list it. */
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
  workflow_definition?: string;
}

export interface StageRun {
  name: string;
  type: string;
  state: RunStage["state"];
  status: string;
  started_at?: string;
  finished_at?: string;
  duration_ms?: number;
  error?: string;
  summary?: string;
  target?: { kind: string; id: string };
}

/** Whether a run is still working, so its stages keep changing. */
function going(state: string): boolean {
  return ["queued", "running", "waiting", "waiting_approval"].includes(state);
}

const STAGE_STATUS: Record<RunStage["state"], string> = {
  pending: "pending",
  running: "running",
  waiting: "running",
  succeeded: "ok",
  failed: "failed",
  skipped: "skipped",
  cancelled: "interrupted",
};

/** Normalises RunStage records into display-ready StageRun rows. */
export function stageRuns(stages: RunStage[]): StageRun[] {
  return stages.map((stage) => {
    const run: StageRun = {
      name: stage.name,
      type: stage.type,
      state: stage.state,
      status: STAGE_STATUS[stage.state] ?? stage.state,
      started_at: stage.started_at,
      finished_at: stage.ended_at,
      error: stage.error,
      summary: stage.summary,
      target: stage.target,
    };
    if (stage.started_at && stage.ended_at) {
      run.duration_ms = Date.parse(stage.ended_at) - Date.parse(stage.started_at);
    }
    return run;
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
      const page = requested ? await api.runs(LIST_PAGE_SIZE, requested) : [];
      if (workflow.value !== requested || request !== requestNumber) return;
      const own = page.map(workflowRun);
      listed.value = keepRows(listed.value, own);
      error.value = "";
      if (!picked || (watched.value && !followed.has(watched.value) && !runs.value.some((run) => run.id === watched.value))) {
        watched.value = runs.value[0]?.id ?? "";
      }
    } catch (cause) {
      if (workflow.value === requested && request === requestNumber) error.value = describeError(cause, errors.common.unknown);
    } finally {
      if (request === requestNumber) loading.value = false;
    }
  }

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
      trail.value = keepValue(trail.value, next);
      if (next.run.dry) {
        tested.value = keepRows(tested.value, [workflowRun(next.run), ...tested.value.filter((run) => run.id !== next.run.id)]);
      }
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
    const listedRun = runs.value.find((run) => run.id === watched.value);
    if (read) return { ...workflowRun(read.run), workflow_definition: read.definition ?? "" };
    return listedRun;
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
