import { defineStore } from "pinia";
import { computed, reactive, ref } from "vue";

import { errors } from "../copy/errors/index.ts";
import {
  api,
  ApiError,
  describeError,
  type ApiErrorDetail,
  type WorkflowDraft,
  type WorkflowInputSpec,
  type WorkflowOutputSpec,
  type WorkflowPrimitive,
  type WorkflowUses,
  type WorkflowVersion,
} from "../lib/api.ts";

export const STARTER_WORKFLOW_SCRIPT = `workflow({
  description: "",
  repository: "none",
}, async (inputs) => {
  await tools.notify({ title: "Done" });
});
`;

export interface WorkflowDefinitionEntry {
  id: string;
  name: string;
  body: string;
  /** The published version the body is. */
  version: number;
  enabled: boolean;
  description?: string;
  inputs?: Record<string, WorkflowInputSpec>;
  outputs?: Record<string, WorkflowOutputSpec>;
  repository?: string;
  uses?: WorkflowUses;
  steps?: string[];
}

export interface WorkflowDefinitionCollection {
  definitions: WorkflowDefinitionEntry[];
}

/** A workflow's unpublished edit. */
export interface WorkflowDraftEntry {
  id: string;
  name: string;
  body: string;
  /** The draft's revision as last read; a save names it. */
  revision: number;
  /** The published version the draft began from, 0 for a workflow not yet published. */
  baseVersion: number;
}

/** The published workflows, their drafts and the primitive vocabulary the server serves. */
export const useWorkflowsStore = defineStore("workflows", () => {
  const definitions = ref<WorkflowDefinitionEntry[]>([]);
  const drafts = ref<WorkflowDraftEntry[]>([]);
  const primitives = ref<WorkflowPrimitive[]>([]);
  const declarations = ref("");
  const loaded = ref(false);
  const loadedId = ref("");
  const error = ref("");
  const validationErrors = ref<ApiErrorDetail[]>([]);
  const saving = ref(false);
  const draftState = reactive({ saving: false, error: "", conflict: false });

  const collection = computed<WorkflowDefinitionCollection>(() => ({ definitions: definitions.value }));
  const state = computed(() => ({
    resource: loaded.value ? collection.value : undefined,
    saving: saving.value,
    error: error.value,
    validationErrors: validationErrors.value,
  }));

  let loadGeneration = 0;

  async function load(id: string): Promise<void> {
    const current = ++loadGeneration;
    try {
      const [published, draft, vocab] = await Promise.all([
        api.workflow(id).catch((cause) => {
          if (cause instanceof ApiError && cause.status === 404) return undefined;
          throw cause;
        }),
        api.workflowDraft(id),
        api.workflowPrimitives(),
      ]);
      if (current !== loadGeneration) return;
      definitions.value = published ? [definitionEntry(published)] : [];
      drafts.value = draft ? [draftEntry(draft)] : [];
      primitives.value = vocab.primitives ?? [];
      declarations.value = vocab.declarations ?? "";
      loadedId.value = id;
      loaded.value = true;
      error.value = "";
      validationErrors.value = [];
    } catch (cause) {
      if (current !== loadGeneration) return;
      error.value = describeError(cause, errors.common.unknown);
    }
  }

  async function reloadDrafts(): Promise<void> {
    const id = loadedId.value;
    if (!id) return;
    try {
      const draft = await api.workflowDraft(id);
      if (loadedId.value !== id) return;
      drafts.value = draft ? [draftEntry(draft)] : [];
    } catch (cause) {
      if (loadedId.value !== id) return;
      draftState.error = describeError(cause, errors.common.unknown);
    }
  }

  // Writes to one workflow's draft run one after another, each naming the
  // revision the one before it returned.
  let writes: Promise<unknown> = Promise.resolve();

  /** Writes a workflow's draft, or discards it when body is undefined. A draft
   * changed elsewhere since it was read is not overwritten: the write fails
   * and draftState.conflict says why. */
  function putDraft(id: string, body: string | undefined): Promise<boolean> {
    const write = writes.then(() => writeDraft(id, body));
    writes = write.catch(() => undefined);
    return write;
  }

  async function writeDraft(id: string, body: string | undefined): Promise<boolean> {
    draftState.saving = true;
    draftState.error = "";
    draftState.conflict = false;
    try {
      const active = id === loadedId.value;
      const held = active ? drafts.value.find((draft) => draft.id === id) : undefined;
      if (body === undefined) {
        if (held) await api.discardWorkflowDraft(id);
        if (active) drafts.value = drafts.value.filter((draft) => draft.id !== id);
        return true;
      }
      const saved = draftEntry(await api.putWorkflowDraft(id, body, held?.revision ?? 0));
      if (active) drafts.value = [...drafts.value.filter((draft) => draft.id !== id), saved];
      return true;
    } catch (cause) {
      if (cause instanceof ApiError && cause.status === 409) draftState.conflict = true;
      else draftState.error = describeError(cause, errors.common.unknown);
      return false;
    } finally {
      draftState.saving = false;
    }
  }

  /** Publishes body as the next version of workflow id. `expected` is the
   * version it was edited from, so a version published since is not overwritten. */
  async function publish(id: string, body: string, expected: number): Promise<boolean> {
    saving.value = true;
    error.value = "";
    validationErrors.value = [];
    try {
      const held = drafts.value.find((draft) => draft.id === id);
      const w = await api.putWorkflow(id, body, expected, held?.revision);
      definitions.value = [...definitions.value.filter((d) => d.id !== id), definitionEntry(w)].sort((a, b) =>
        a.name.localeCompare(b.name),
      );
      drafts.value = drafts.value.filter((draft) => draft.id !== id);
      return true;
    } catch (cause) {
      error.value = describeError(cause, errors.common.unknown);
      validationErrors.value = cause instanceof ApiError && cause.details ? cause.details : [];
      return false;
    } finally {
      saving.value = false;
    }
  }

  /** Creates a workflow called name with body as its draft, and returns its id,
   * or undefined when it couldn't be created. */
  async function create(name: string, body: string): Promise<string | undefined> {
    draftState.error = "";
    try {
      const { id } = await api.createWorkflow(name);
      drafts.value = [...drafts.value, draftEntry(await api.putWorkflowDraft(id, body, 0))];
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

  function clearErrors(): void {
    error.value = "";
    validationErrors.value = [];
  }

  return {
    state,
    loadedId,
    drafts,
    draftState,
    putDraft,
    reloadDrafts,
    clearErrors,
    error,
    validationErrors,
    collection,
    primitives,
    declarations,
    load,
    publish,
    create,
    remove,
  };
});

function definitionEntry(w: WorkflowVersion): WorkflowDefinitionEntry {
  return {
    id: w.id,
    name: w.name,
    body: w.body,
    version: w.version,
    enabled: w.enabled,
    description: w.description,
    inputs: w.inputs,
    outputs: w.outputs,
    repository: w.repository,
    uses: w.uses,
    steps: w.steps,
  };
}

function draftEntry(draft: WorkflowDraft): WorkflowDraftEntry {
  return {
    id: draft.workflow_id,
    name: draft.name,
    body: draft.body,
    revision: draft.revision,
    baseVersion: draft.base_version,
  };
}
