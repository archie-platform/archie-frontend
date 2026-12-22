import { computed, onMounted, ref, watch, type Ref } from "vue";

import { errors } from "@/copy/errors";
import { api, describeError, type Trigger, type WorkflowInputSpec, type WorkflowSummary } from "@/lib/api";
import { LIST_PAGE_SIZE } from "@/lib/page-sizes";
import { usePoll, useRead } from "@/lib/use-read";
import { useLiveResource } from "@/stores/session";

export interface WorkflowRow {
  id: string;
  name: string;
  description?: string;
  /** The published version; 0 for a workflow with only a draft. */
  version: number;
  inputs?: Record<string, WorkflowInputSpec>;
  steps: number;
  published: string;
  by?: string;
  enabled: boolean;
  /** Has an unpublished edit. */
  draft: boolean;
  /** What starts it, one entry per distinct way. */
  starts: string[];
  runs: number;
  succeeded: number;
  running: number;
  last?: { id: string; state: string; created_at: string };
}

const time = (at?: string) => (at ? Date.parse(at) : 0);

/** "24h0m0s" as the server prints a Go duration, "24h" as a person reads it. */
export function interval(duration: string): string {
  return duration.replace(/(?<=\D)0s$/, "").replace(/(?<=\D)0m$/, "");
}

/** How an event trigger starts its workflow, in words. */
export function startedBy(trigger: Trigger): string {
  return `${trigger.source} ${trigger.declared_event_type}`;
}

/** Running workflows first, then by how recently they ran, then by name. */
export function byActivity(a: WorkflowRow, b: WorkflowRow): number {
  const live = (b.running ? 1 : 0) - (a.running ? 1 : 0);
  if (live) return live;
  return time(b.last?.created_at) - time(a.last?.created_at) || a.name.localeCompare(b.name);
}

/** The workflows, published or only drafted, with what starts each and how its
 * runs went. The counts come from the server, which counts every run. The
 * server filters the published list, so a filter narrows that. */
export function useWorkflowList(sysQuery: Ref<string> | string = "") {
  const filter = computed(() => (typeof sysQuery === "string" ? sysQuery : sysQuery.value));
  const published = ref<WorkflowSummary[]>([]);
  const more = ref(false);
  const busy = ref(false);
  const loadError = ref("");
  // A page the operator has since replaced is dropped when it lands.
  let attempt = 0;
  // Walking further into the list leaves the live refresh on the first page alone.
  const walked = ref(false);

  async function load(next = false): Promise<void> {
    const mine = ++attempt;
    busy.value = true;
    try {
      const body = await api.workflowList({
        sys_query: filter.value,
        limit: LIST_PAGE_SIZE,
        offset: next ? published.value.length : 0,
      });
      if (mine !== attempt) return;
      published.value = next ? [...published.value, ...(body.workflows ?? [])] : (body.workflows ?? []);
      more.value = body.more;
      walked.value = next;
      loadError.value = "";
    } catch (cause) {
      if (mine !== attempt) return;
      loadError.value = describeError(cause, errors.common.unknown);
    } finally {
      if (mine === attempt) busy.value = false;
    }
  }

  const drafts = useRead(() => api.workflowDrafts());
  const triggers = useRead(() => api.triggers());
  const schedules = useRead(() => api.schedules());
  const stats = useRead(() => api.workflowStats());
  const others = () => Promise.all([drafts.reload(), triggers.reload(), schedules.reload(), stats.reload()]).then(() => undefined);
  const reload = () => Promise.all([load(), others()]).then(() => undefined);
  watch(filter, () => void load());
  onMounted(() => void reload());
  const refresh = () => {
    if (!walked.value) void load();
    void others();
  };
  useLiveResource(null, refresh);
  usePoll(refresh);

  const rows = computed<WorkflowRow[]>(() => {
    const counted = new Map((stats.data.value ?? []).map((s) => [s.workflow_id, s]));
    const held = new Set((drafts.data.value?.drafts ?? []).map((d) => d.workflow_id));
    const row = (id: string, name: string, own: Partial<WorkflowRow>): WorkflowRow => {
      const s = counted.get(id);
      return {
        id,
        name,
        version: 0,
        steps: 0,
        published: "",
        enabled: true,
        draft: held.has(id),
        starts: [
          ...new Set([
            ...(triggers.data.value ?? []).filter((t) => t.workflow_id === id).map(startedBy),
            ...(schedules.data.value ?? []).filter((s) => s.workflow_id === id).map((s) => s.name),
          ]),
        ],
        runs: s?.total ?? 0,
        succeeded: s?.succeeded ?? 0,
        running: s?.active ?? 0,
        last: s ? { id: s.last_run.id, state: s.last_run.state, created_at: s.last_run.at } : undefined,
        ...own,
      };
    };
    const publishedRows = published.value.map((w) =>
      row(w.id, w.name, { description: w.description, version: w.version, inputs: w.inputs, steps: w.steps?.length ?? 0, published: w.created_at, by: w.created_by, enabled: w.enabled }),
    );
    const known = new Set(publishedRows.map((r) => r.id));
    // The server filters published workflows only, so a draft with no version
    // is left out of a filtered list rather than shown unfiltered.
    const drafted = (drafts.data.value?.drafts ?? [])
      .filter((d) => !d.base_version && !known.has(d.workflow_id) && !filter.value)
      .map((d) => row(d.workflow_id, d.name, { published: d.updated_at, by: d.updated_by }));
    return [...publishedRows, ...drafted].sort(byActivity);
  });
  /** Triggers, drafts or counts that failed to load: rows show without them, beside this. */
  const partial = computed(() => triggers.error.value || schedules.error.value || stats.error.value || drafts.error.value);
  return {
    rows,
    error: loadError,
    partial,
    loading: computed(() => busy.value && !published.value.length),
    loadingMore: computed(() => busy.value && !!published.value.length),
    more,
    loadMore: () => void load(true),
    reload,
    triggersKnown: computed(() => !!triggers.data.value),
    runsKnown: computed(() => !!stats.data.value),
  };
}
