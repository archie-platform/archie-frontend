import { ref } from "vue";

import { errors } from "@/copy/errors";
import { api, describeError, type EventSource_ } from "@/lib/api";
import { captures } from "@/pages/events/inspector/lib/state";
import {
  cleanRule,
  parseHeaderLines,
  type EventType,
  type Proposal,
  type Rule,
} from "@/pages/events/inspector/lib/event-types";

/**
 * The inspector's event types: the named ones, and the groups of unidentified
 * captures proposed as types. The server groups and infers; this module holds
 * the read and one editing session at a time.
 */

interface EventTypesResponse {
  enabled?: boolean;
  event_types?: EventType[];
  proposals?: Proposal[];
}

export const eventTypes = ref<EventType[]>([]);
export const proposals = ref<Proposal[]>([]);
export const eventTypesEnabled = ref(true);
export const eventTypesError = ref<string | null>(null);
/** True until the first read settled, so the list can wait instead of
 * presenting a pending read as an empty one. */
export const eventTypesLoading = ref(true);

/** The editor's modes: naming a proposal, pasting an example, editing a type. */
type DraftMode = "proposal" | "paste" | "edit";

export interface Draft {
  mode: DraftMode;
  id: string | null;
  sourceId: string;
  name: string;
  rule: Rule;
  headersText: string;
  body: string;
  exampleHeaders: Record<string, string>;
}

export const draft = ref<Draft | null>(null);

/** The sources the caller can see, for naming a proposal's or a type's source. */
export const eventSources = ref<EventSource_[]>([]);

/** The label of a source, or "" when it is unknown. */
export function sourceLabel(id: string): string {
  return eventSources.value.find((s) => s.id === id)?.label ?? "";
}
export const saving = ref(false);
export const saveError = ref<string | null>(null);

let generation = 0;
export async function loadEventTypes(): Promise<void> {
  const current = ++generation;
  try {
    const [res, sources] = await Promise.all([api.eventTypes<EventTypesResponse>(), api.eventSources()]);
    if (current !== generation) return;
    eventSources.value = sources;
    eventTypesEnabled.value = res.enabled !== false;
    eventTypes.value = res.event_types || [];
    proposals.value = res.proposals || [];
    eventTypesError.value = null;
  } catch (err) {
    if (current !== generation) return;
    eventTypesError.value = describeError(err, errors.common.unknown);
  } finally {
    eventTypesLoading.value = false;
  }
}

function copyRule(rule: Rule): Rule {
  return {
    headers: (rule.headers || []).map((h) => ({ ...h })),
    payload: (rule.payload || []).map((p) => ({ ...p })),
  };
}

function open(next: Draft): void {
  saveError.value = null;
  draft.value = next;
}

export function nameProposal(p: Proposal): void {
  const sample = captures.value.find((c) => String(c.id) === p.sample_id);
  open({
    mode: "proposal",
    id: null,
    sourceId: p.source_id,
    name: "",
    rule: copyRule(p.rule),
    headersText: "",
    body: sample?.body || "",
    exampleHeaders: p.headers || {},
  });
}

export function pasteExample(sourceId = ""): void {
  open({
    mode: "paste",
    id: null,
    sourceId,
    name: "",
    rule: { headers: [], payload: [] },
    headersText: "",
    body: "",
    exampleHeaders: {},
  });
}

export function editEventType(t: EventType): void {
  open({
    mode: "edit",
    id: t.id,
    sourceId: t.source_id,
    name: t.name,
    rule: copyRule(t.rule),
    headersText: "",
    body: "",
    exampleHeaders: {},
  });
}

export function closeDraft(): void {
  draft.value = null;
}

export async function saveDraft(): Promise<void> {
  const d = draft.value;
  if (!d) return;
  saving.value = true;
  try {
    if (d.mode === "edit" && d.id) {
      await api.eventTypeUpdate(d.id, {
        name: d.name,
        rule: cleanRule(d.rule),
      });
    } else {
      const headers =
        d.mode === "paste" ? parseHeaderLines(d.headersText) : d.exampleHeaders;
      await api.eventTypeCreate({
        source_id: d.sourceId,
        name: d.name,
        // A pasted example's rule is inferred by the server from what was pasted.
        rule: d.mode === "paste" ? undefined : cleanRule(d.rule),
        example: { headers, body: d.body },
      });
    }
    draft.value = null;
    await loadEventTypes();
  } catch (err) {
    saveError.value = describeError(err, errors.common.unknown);
  } finally {
    saving.value = false;
  }
}

/** The type awaiting a delete confirmation: its events become unidentified. */
export const pendingDelete = ref<EventType | null>(null);

export async function confirmDelete(): Promise<void> {
  const t = pendingDelete.value;
  pendingDelete.value = null;
  if (!t) return;
  try {
    await api.eventTypeDelete(t.id);
    await loadEventTypes();
  } catch (err) {
    eventTypesError.value = describeError(err, errors.common.unknown);
  }
}
