import { defineStore } from "pinia";
import { computed, reactive, ref } from "vue";

import { errors } from "../copy/errors/index.ts";
import { api, ApiError, describeError, type WorkflowDraft, type WorkflowVersion } from "../lib/api.ts";
import type { StepTypeInfo } from "../workflows/workflow-yaml.ts";

export interface WorkflowDefinitionEntry {
  id: string;
  name: string;
  yaml: string;
  /** The published version the yaml is. */
  version: number;
  enabled: boolean;
}
export interface WorkflowDefinitionCollection {
  definitions: WorkflowDefinitionEntry[];
}

/** A workflow's unpublished edit. */
export interface WorkflowDraftEntry {
  id: string;
  name: string;
  yaml: string;
  /** The draft's revision as last read; a save names it. */
  revision: number;
  /** The published version the draft began from, 0 for a workflow not yet published. */
  baseVersion: number;
}

/** The published workflows, their drafts and the step vocabulary the server serves. */
export const useWorkflowsStore = defineStore("workflows", () => {
  const definitions = ref<WorkflowDefinitionEntry[]>([]);
  const drafts = ref<WorkflowDraftEntry[]>([]);
  const stepTypes = ref<StepTypeInfo[]>([]);
  const loaded = ref(false);
  const error = ref("");
  const saving = ref(false);
  const draftState = reactive({ saving: false, error: "", conflict: false });

  const collection = computed<WorkflowDefinitionCollection>(() => ({ definitions: definitions.value }));
  const state = computed(() => ({ resource: loaded.value ? collection.value : undefined, saving: saving.value, error: error.value }));

  async function load(): Promise<void> {
    try {
      const [published, held, types] = await Promise.all([api.workflowList(), api.workflowDrafts(), api.workflowStepTypes()]);
      definitions.value = published.map(definitionEntry);
      drafts.value = held.map(draftEntry);
      stepTypes.value = types as StepTypeInfo[];
      loaded.value = true;
      error.value = "";
    } catch (cause) {
      error.value = describeError(cause, errors.common.unknown);
    }
  }

  async function reloadDrafts(): Promise<void> {
    try {
      drafts.value = (await api.workflowDrafts()).map(draftEntry);
    } catch (cause) {
      draftState.error = describeError(cause, errors.common.unknown);
    }
  }

  // Writes to one workflow's draft run one after another, each naming the
  // revision the one before it returned.
  let writes: Promise<unknown> = Promise.resolve();

  /** Writes a workflow's draft, or discards it when yaml is undefined. A draft
   * changed elsewhere since it was read is not overwritten: the write fails
   * and draftState.conflict says why. */
  function putDraft(id: string, yaml: string | undefined): Promise<boolean> {
    const write = writes.then(() => writeDraft(id, yaml));
    writes = write.catch(() => undefined);
    return write;
  }

  async function writeDraft(id: string, yaml: string | undefined): Promise<boolean> {
    draftState.saving = true;
    draftState.error = "";
    draftState.conflict = false;
    try {
      const held = drafts.value.find((draft) => draft.id === id);
      if (yaml === undefined) {
        if (held) await api.discardWorkflowDraft(id);
        drafts.value = drafts.value.filter((draft) => draft.id !== id);
        return true;
      }
      const saved = draftEntry(await api.putWorkflowDraft(id, yaml, held?.revision ?? 0));
      drafts.value = [...drafts.value.filter((draft) => draft.id !== id), saved];
      return true;
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) draftState.conflict = true;
      else draftState.error = describeError(cause, errors.common.unknown);
      return false;
    } finally {
      draftState.saving = false;
    }
  }

  /** Publishes yaml as the next version of workflow id. `expected` is the
   * version it was edited from, so a version published since is not overwritten. */
  async function publish(id: string, yaml: string, expected: number): Promise<boolean> {
    saving.value = true;
    error.value = "";
    try {
      const w = await api.putWorkflow(id, yaml, expected);
      definitions.value = [...definitions.value.filter((d) => d.id !== id), definitionEntry(w)].sort((a, b) => a.name.localeCompare(b.name));
      drafts.value = drafts.value.filter((draft) => draft.id !== id);
      return true;
    } catch (cause) {
      error.value = describeError(cause, errors.common.unknown);
      return false;
    } finally {
      saving.value = false;
    }
  }

  /** Creates a workflow called name with yaml as its draft, and returns its id,
   * or undefined when it couldn't be created. */
  async function create(name: string, yaml: string): Promise<string | undefined> {
    draftState.error = "";
    try {
      const { id } = await api.createWorkflow(name);
      drafts.value = [...drafts.value, draftEntry(await api.putWorkflowDraft(id, yaml, 0))];
      return id;
    } catch (cause) {
      draftState.error = describeError(cause, errors.common.unknown);
      return undefined;
    }
  }

  /** Deletes a workflow with its draft; the server refuses while anything still refers to it. */
  async function remove(id: string): Promise<boolean> {
    saving.value = true;
    error.value = "";
    try {
      await api.deleteWorkflow(id);
      definitions.value = definitions.value.filter((d) => d.id !== id);
      drafts.value = drafts.value.filter((draft) => draft.id !== id);
      return true;
    } catch (cause) {
      error.value = describeError(cause, errors.common.unknown);
      return false;
    } finally {
      saving.value = false;
    }
  }

  return { state, drafts, draftState, putDraft, reloadDrafts, error, collection, stepTypes, load, publish, create, remove };
});

function definitionEntry(w: WorkflowVersion): WorkflowDefinitionEntry {
  return { id: w.id, name: w.name, yaml: w.body, version: w.version, enabled: w.enabled };
}

function draftEntry(draft: WorkflowDraft): WorkflowDraftEntry {
  return { id: draft.workflow_id, name: draft.name, yaml: draft.body, revision: draft.revision, baseVersion: draft.base_version };
}
