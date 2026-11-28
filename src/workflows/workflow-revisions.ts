import { ref, watch, type Ref } from "vue";
import { parseDocument } from "yaml";

import { api, describeError } from "../lib/api.ts";
import { errors } from "../copy/errors/index.ts";
import { workflowGraph } from "./workflow-graph.ts";

/** One published version of a workflow. */
export interface WorkflowRevision {
  version: number;
  change: "added" | "edited" | "removed";
  /** The workflow's YAML at this revision; null when the revision removed it. */
  yaml: string | null;
  actor: string;
  source: string;
  at?: string;
}

/**
 * The revision a run used: the newest one holding the YAML the run pinned that
 * was already in place when the run was created. A test run pins a draft that
 * no revision holds.
 */
export function revisionOfRun(revisions: WorkflowRevision[], pinned?: string, createdAt?: string): WorkflowRevision | undefined {
  if (!pinned) return undefined;
  const matches = revisions.filter((revision) => revision.yaml === pinned);
  const created = createdAt ? Date.parse(createdAt) : NaN;
  return matches.find((revision) => !revision.at || Number.isNaN(created) || Date.parse(revision.at) <= created) ?? matches.at(-1);
}

export interface DiffLine {
  kind: "same" | "add" | "del";
  text: string;
}

/** A line diff from `before` to `after`: `del` lines are only in `before`. */
export function lineDiff(before: string, after: string): DiffLine[] {
  const a = before.split("\n");
  const b = after.split("\n");
  const lcs: number[][] = Array.from({ length: a.length + 1 }, () => new Array<number>(b.length + 1).fill(0));
  for (let i = a.length - 1; i >= 0; i--)
    for (let j = b.length - 1; j >= 0; j--)
      lcs[i]![j] = a[i] === b[j] ? lcs[i + 1]![j + 1]! + 1 : Math.max(lcs[i + 1]![j]!, lcs[i]![j + 1]!);
  const out: DiffLine[] = [];
  let i = 0;
  let j = 0;
  while (i < a.length && j < b.length) {
    if (a[i] === b[j]) out.push({ kind: "same", text: a[i++]! }), j++;
    else if (lcs[i + 1]![j]! >= lcs[i]![j + 1]!) out.push({ kind: "del", text: a[i++]! });
    else out.push({ kind: "add", text: b[j++]! });
  }
  while (i < a.length) out.push({ kind: "del", text: a[i++]! });
  while (j < b.length) out.push({ kind: "add", text: b[j++]! });
  return out;
}

export type Mark = "added" | "removed" | "changed";

function stepsOf(source: string): Map<string, { node: string; signature: string }> {
  const value: unknown = parseDocument(source).toJS();
  const steps = new Map<string, { node: string; signature: string }>();
  for (const node of workflowGraph(source).nodes) {
    const { kind, path, stage, occurrence } = node.data;
    if (node.type !== "step" || kind !== "step" || !path || stage === undefined) continue;
    let at: unknown = value;
    for (const part of path) at = (at as Record<string | number, unknown> | undefined)?.[part];
    steps.set(`${stage}#${occurrence ?? 0}`, { node: node.id, signature: JSON.stringify(at ?? null) });
  }
  return steps;
}

/**
 * Marks the steps of `source` that differ from `other`, by canvas node id. A
 * step `other` lacks is marked `missing`: "removed" when `source` is the older
 * definition, "added" when it is the newer.
 */
export function stepMarks(source: string, other: string, missing: "added" | "removed"): Record<string, Mark> {
  const here = stepsOf(source);
  const there = stepsOf(other);
  const marks: Record<string, Mark> = {};
  for (const [identity, step] of here) {
    const counterpart = there.get(identity);
    if (!counterpart) marks[step.node] = missing;
    else if (counterpart.signature !== step.signature) marks[step.node] = "changed";
  }
  return marks;
}

/** Every published version of the workflow with id `workflow`, newest first,
 * read again when a new version is published. */
export function useWorkflowHistory(workflow: Ref<string>, published: Ref<number>) {
  const revisions = ref<WorkflowRevision[]>([]);
  const error = ref("");
  const loaded = ref(false);

  let generation = 0;
  async function reload(): Promise<void> {
    const current = ++generation;
    const requested = workflow.value;
    try {
      const versions = await Promise.all(Array.from({ length: published.value }, (_, i) => api.workflow(requested, i + 1)));
      if (current !== generation) return;
      revisions.value = versions
        .map((w) => ({ version: w.version, change: w.version === 1 ? ("added" as const) : ("edited" as const), yaml: w.body, actor: w.created_by ?? "", source: "", at: w.created_at }))
        .reverse();
      error.value = "";
      loaded.value = true;
    } catch (err) {
      if (current !== generation) return;
      error.value = describeError(err, errors.workflows.history.notLoaded);
    }
  }
  watch([name, published], () => void reload(), { immediate: true });
  return { revisions, error, loaded, reload };
}
