import { defineStore } from "pinia";
import { computed, onScopeDispose, reactive, ref, shallowReactive, watch } from "vue";
import { errors } from "../copy/errors/index.ts";
import { describeError } from "../lib/api.ts";

import { diffValues, revertChange, saveInOrder, type Change } from "../lib/changes.ts";
import {
  draftValidators,
  type BlockingField,
  type FieldIssue,
} from "../settings/validation.ts";

interface ModuleSetting<T> {
  title: string | ((saved: T) => string);
  saved: T;
  read: () => Promise<T>;
  write: (value: T) => Promise<T>;
  validate?: (value: T) => FieldIssue[];
}

interface ModuleDraft extends ModuleSetting<unknown> {
  value: unknown;
}

export const useSettingsStore = defineStore("settings", () => {
  const reviewing = ref(false);
  const savingDrafts = ref(false);
  const moduleDrafts = shallowReactive(new Map<string, ModuleDraft>());

  // One save error per tracked section, shown beside it and in the review.
  const states = reactive<Record<string, { error?: string }>>({});

  function stateFor(kind: string): { error?: string } {
    return (states[kind] ??= {});
  }

  function pageErrorFor(kind: string): string | undefined {
    return reviewing.value && changesFor(kind).length > 0
      ? undefined
      : stateFor(kind).error;
  }

  function trackModuleSetting<T>(kind: string, setting: ModuleSetting<T>): void {
    const held = moduleDrafts.get(kind);
    if (held && (savingDrafts.value || changesFor(kind).length)) return;
    const { title, write, validate } = setting;
    moduleDrafts.set(kind, {
      ...setting,
      title: typeof title === "string" ? title : (saved) => title(saved as T),
      value: setting.saved,
      write: (value) => write(value as T),
      validate: validate && ((value) => validate(value as T)),
    });
  }

  function forgetModuleSetting(kind: string): void {
    moduleDrafts.delete(kind);
    stateFor(kind).error = undefined;
  }

  const moduleKinds = computed(() => [...moduleDrafts.keys()].sort());
  const moduleTitle = (kind: string) => {
    const draft = moduleDrafts.get(kind);
    return typeof draft?.title === "function" ? draft.title(draft.saved) : draft?.title;
  };
  const moduleSaved = (kind: string) => moduleDrafts.get(kind)?.saved;

  /** The edited value of a kind, read-only: edits go through setDraftValue. */
  function draftValue(kind: string): unknown {
    return moduleDrafts.get(kind)?.value;
  }

  function setDraftValue(kind: string, value: unknown): void {
    const module = moduleDrafts.get(kind);
    if (!module || savingDrafts.value) return;
    moduleDrafts.set(kind, { ...module, value });
    stateFor(kind).error = undefined;
  }

  function resetDraft(kind: string): void {
    const module = moduleDrafts.get(kind);
    if (module) setDraftValue(kind, module.saved);
  }

  /** Undoes one change in a draft and keeps the rest. */
  function revertDraftChange(kind: string, change: Change): void {
    if (moduleDrafts.has(kind))
      setDraftValue(kind, revertChange(draftValue(kind), change));
  }

  // The diff for every draft, computed once per change. The save bar and each
  // page's inline errors read this one map, so no consumer forks its own notion
  // of what is dirty.
  const changesByKind = computed<Record<string, Change[]>>(() => {
    const byKind: Record<string, Change[]> = {};
    for (const [kind, draft] of moduleDrafts)
      byKind[kind] = diffValues(draft.saved, draft.value);
    return byKind;
  });

  function changesFor(kind: string): Change[] {
    return changesByKind.value[kind] ?? [];
  }

  /** Every section with something to save. */
  const dirtyKinds = computed(() =>
    moduleKinds.value.filter((kind) => changesFor(kind).length > 0),
  );

  // Drafts survive in-app navigation; only unloading the document can lose them.
  const warnUnload = (event: BeforeUnloadEvent) => event.preventDefault();
  if (typeof window !== "undefined") {
    watch(dirtyKinds, (kinds) => {
      window.removeEventListener("beforeunload", warnUnload);
      if (kinds.length) window.addEventListener("beforeunload", warnUnload);
    });
    onScopeDispose(() => window.removeEventListener("beforeunload", warnUnload));
  }

  /** Invalid fields across every dirty section. Derived from dirtyKinds, so a
   * save can only be blocked by a section that has something to save. */
  const invalidFields = computed<BlockingField[]>(() =>
    dirtyKinds.value.flatMap((kind) => issuesFor(kind).map((issue) => ({ ...issue, kind }))),
  );

  /** The issues for one section, empty unless it has unsaved changes. The
   * pages read this, so an inline error and the save bar can never disagree. */
  function issuesFor(kind: string): FieldIssue[] {
    if (changesFor(kind).length === 0) return [];
    const validate = moduleDrafts.get(kind)?.validate ?? draftValidators[kind];
    return validate ? validate(draftValue(kind)) : [];
  }

  async function saveModuleDraft(kind: string, draft: ModuleDraft): Promise<boolean> {
    const state = stateFor(kind);
    state.error = undefined;
    try {
      // A preflight read can catch a change since review, but these module
      // APIs do not make the following PUT conditional on what we read.
      const latest = await draft.read();
      if (!diffValues(latest, draft.value).length) {
        moduleDrafts.set(kind, { ...draft, saved: latest, value: latest });
        return true;
      }
      if (diffValues(draft.saved, latest).length) {
        moduleDrafts.set(kind, { ...draft, saved: latest });
        state.error = errors.stores.settings.conflict;
        return false;
      }
      const saved = await draft.write(draft.value);
      moduleDrafts.set(kind, { ...draft, saved, value: saved });
      return true;
    } catch (error) {
      state.error = describeError(error, errors.common.unknown);
      return false;
    }
  }

  function saveDraft(kind: string): Promise<boolean> {
    const module = moduleDrafts.get(kind);
    return module ? saveModuleDraft(kind, module) : Promise.resolve(true);
  }

  async function saveDrafts() {
    const kinds = dirtyKinds.value;
    if (savingDrafts.value || invalidFields.value.length)
      return { saved: [], failed: kinds[0], untouched: kinds };
    savingDrafts.value = true;
    try {
      return await saveInOrder(kinds, saveDraft);
    } finally {
      savingDrafts.value = false;
    }
  }

  return {
    reviewing,
    savingDrafts,
    moduleKinds,
    moduleTitle,
    moduleSaved,
    trackModuleSetting,
    forgetModuleSetting,
    pageErrorFor,
    changesFor,
    dirtyKinds,
    invalidFields,
    issuesFor,
    draftValue,
    setDraftValue,
    resetDraft,
    revertDraftChange,
    saveDrafts,
    stateFor,
  };
});
