import { computed, onMounted, onUnmounted, ref, watch } from "vue";

import { errors } from "@/copy/errors";
import { api, describeError } from "@/lib/api";
import { router } from "@/router";
import { answerApproval } from "@/runs/answer";
import { readTurn } from "./stream";
import { askOf, promptOf, transcriptOf } from "./transcript";
import type { ChatAsk, ChatMessage, ChatSession, ChatToolCall, StreamingTurn } from "./types";

/**
 * The chat dock's shared state. The dock and the topbar button are separate
 * components and the dock survives a navigation, so the conversation lives in
 * a module rather than in either component.
 */

/** A turn that never settles must not hold the composer closed forever. */
const STREAM_TIMEOUT_MS = 120000;
const STOPPED_TEXT = "Turn stopped.";

export const sessions = ref<ChatSession[]>([]);
export const currentSession = ref("");
export const messages = ref<ChatMessage[]>([]);
export const streamingTurn = ref<StreamingTurn | null>(null);
/** Messages sent while a turn runs, oldest first; each goes when the turn before it ends. */
export const queuedMessages = ref<string[]>([]);

export const statusText = ref("Ready");
export const isSending = ref(false);
export const isLoadingSession = ref(false);
/** A failed conversation load or action, shown in the transcript with a Retry. */
export const sessionError = ref("");

/** Whether a chat model is configured, so a prompt sent now can be answered. */
export const chatModelReady = ref(false);
/** Why no model can answer, when none can. */
export const modelError = ref("");

/** Whether the dock shows the conversation; the dock, Ctrl+/ and the topbar button share it. */
export const dockExpanded = ref(false);
/** A suggested prompt under the pointer or focus, previewed as the composer placeholder. */
export const placeholderHint = ref("");

const drafts = ref<Record<string, string>>({});
/** The unsent text of the open conversation; each conversation keeps its own. */
export const composerText = computed({
  get: () => drafts.value[currentSession.value] ?? "",
  set: (value: string) => {
    drafts.value = { ...drafts.value, [currentSession.value]: value };
  },
});

let activeController: AbortController | null = null;
// The turn the active controller is reading, once the server has it.
let activeTurnID = "";
// Bumped on every conversation switch: a turn started in an earlier
// conversation is detached and must not write into the one now open.
let sessionEpoch = 0;
// Set by "New chat": the server creates the conversation with its first
// message, so until then the session list must not reopen an older one.
let startedFresh = false;

function abortActiveTurn(): void {
  activeController?.abort();
}

function isCurrentSession(id: string): boolean {
  return currentSession.value === id;
}

/** Clears the transcript for a conversation switch and detaches any running turn. */
function resetConversation(id: string): void {
  sessionEpoch++;
  abortActiveTurn();
  currentSession.value = id;
  messages.value = [];
  streamingTurn.value = null;
  queuedMessages.value = [];
  sessionError.value = "";
}

async function refreshSessions(): Promise<void> {
  const data = await api.chatSessions();
  sessions.value = data.sessions ?? [];
  chatModelReady.value = !!data.active_model;
  modelError.value = data.model_error ?? "";
  const first = sessions.value[0];
  if (!currentSession.value && first && !startedFresh) await selectSession(first.session_id);
}

/** The session list after a turn or delete; a failure is reported without failing the caller. */
function refreshSessionsQuietly(): Promise<void> {
  return refreshSessions().catch((err) => {
    sessionError.value = errors.chat.session.refreshList(describeError(err, errors.common.unknown));
  });
}

/** The open conversation, created on the server when there is none yet. */
async function ensureSession(): Promise<string> {
  if (currentSession.value) return currentSession.value;
  const created = await api.chatCreateSession();
  // The text typed into the new chat stays with it.
  drafts.value = { ...drafts.value, [created.session_id]: drafts.value[""] ?? "" };
  currentSession.value = created.session_id;
  startedFresh = false;
  sessions.value = [created, ...sessions.value];
  return created.session_id;
}

export async function selectSession(id: string): Promise<void> {
  if (!id) return;
  resetConversation(id);
  startedFresh = false;
  isLoadingSession.value = true;
  try {
    const turns = await api.chatTurns(id);
    if (!isCurrentSession(id)) return;
    const last = turns.at(-1);
    const open = last && (last.state === "queued" || last.state === "running") ? last : undefined;
    // A turn still being answered is followed live rather than shown half done.
    messages.value = transcriptOf(open ? turns.slice(0, -1) : turns);
    if (open) {
      messages.value = [...messages.value, promptOf(open)];
      void sendMessage({ follow: open.id, text: open.text });
    }
  } catch (err) {
    if (isCurrentSession(id)) sessionError.value = describeError(err, errors.chat.session.loadMessages);
  } finally {
    if (isCurrentSession(id)) isLoadingSession.value = false;
  }
}

/** Opens an empty conversation; the server creates it with its first message. */
export function newChat(): void {
  resetConversation("");
  startedFresh = true;
}

export async function renameSession(title: string): Promise<void> {
  const id = currentSession.value;
  if (!id) return;
  try {
    const renamed = await api.chatRenameSession(id, title);
    sessions.value = sessions.value.map((s) => (s.session_id === id ? renamed : s));
  } catch (err) {
    sessionError.value = describeError(err, errors.chat.session.rename);
  }
}

/** Deletes the open conversation and opens the next one. */
export async function deleteSession(): Promise<void> {
  const id = currentSession.value;
  if (!id) return;
  try {
    await api.chatDeleteSession(id);
  } catch (err) {
    sessionError.value = describeError(err, errors.chat.session.delete);
    return;
  }
  newChat();
  startedFresh = false;
  await refreshSessionsQuietly();
}

/**
 * Re-reads the open conversation, so a message the server added (an approved
 * action's outcome) appears. A turn in flight owns the transcript, so the reload
 * is skipped until it ends.
 */
export async function reloadTranscript(): Promise<void> {
  const id = currentSession.value;
  const inFlight = () => !!streamingTurn.value && !streamingTurn.value.stopped;
  if (!id || inFlight()) return;
  try {
    const transcript = transcriptOf(await api.chatTurns(id));
    if (!isCurrentSession(id) || inFlight()) return;
    messages.value = transcript;
    streamingTurn.value = null;
  } catch {
    // The next outcome, or reopening the conversation, reads it again.
  }
}

/**
 * Answers a held action. Throws when the server refuses the answer, so the
 * card stays up with the error; on success the card leaves and the action's
 * outcome arrives with the reloaded turn.
 */
export async function answerAsk(ask: ChatAsk, approve: boolean): Promise<void> {
  await answerApproval(ask.id, approve);
  const without = (asks: ChatAsk[] = []) => asks.filter((a) => a.id !== ask.id);
  messages.value = messages.value.map((m) => (m.approvals ? { ...m, approvals: without(m.approvals) } : m));
  if (streamingTurn.value) {
    streamingTurn.value = { ...streamingTurn.value, approvals: without(streamingTurn.value.approvals) };
  }
  void reloadTranscript();
}

export function removeQueued(index: number): void {
  queuedMessages.value = queuedMessages.value.filter((_, i) => i !== index);
}

/** Moves a queued message back into the composer, after anything already typed. */
export function editQueued(index: number): void {
  const text = queuedMessages.value[index];
  if (text === undefined) return;
  removeQueued(index);
  composerText.value = composerText.value.trim() ? `${composerText.value}\n${text}` : text;
}

// A turn that ended, stopped included, sends the next queued message. A failed
// turn holds the queue so nothing overtakes its retry.
watch(isSending, (sending) => {
  if (sending || streamingTurn.value?.isError) return;
  const [next, ...rest] = queuedMessages.value;
  if (next === undefined) return;
  queuedMessages.value = rest;
  void sendMessage({ text: next });
});

/** The page the operator is on, without the hash the server never sees. */
function currentPage(): string {
  return router.currentRoute.value.fullPath.split("#")[0] || "/";
}

// The page whose tag the operator removed. Navigating elsewhere shows the tag
// again, so the dismissal never outlives the page it was made on.
const clearedPage = ref("");
watch(currentPage, () => {
  clearedPage.value = "";
});

/** The page the next message is about, shown as a tag above the composer. */
export const pageTag = computed(() => {
  const page = currentPage();
  if (page === clearedPage.value) return null;
  const route = router.currentRoute.value;
  let label = page;
  if (route.name === "workflow") label = `Workflow ${route.params.id}`;
  else if (typeof route.meta.label === "string") label = route.meta.label;
  return { page, label };
});

export function clearPageTag(): void {
  clearedPage.value = currentPage();
}

/** What a page that edits something Archie can change runs around a turn: save first, reload after. */
let turnHooks: { before?: () => Promise<void>; after?: () => void } = {};
export function setTurnHooks(hooks: typeof turnHooks): void {
  turnHooks = hooks;
}

export interface SendOptions {
  /** Text to send instead of the composer's, which is left as typed. */
  text?: string;
  /** A failed turn's text, resent without adding it to the transcript again. */
  retry?: string;
  /** A turn the server already has: follow its stream instead of sending. */
  follow?: string;
}

export async function sendMessage(opts: SendOptions = {}): Promise<void> {
  // A conversation switch bumps sessionEpoch and detaches this turn.
  const epoch = sessionEpoch;
  const fromComposer = opts.text === undefined && opts.retry === undefined;
  const text = (opts.retry ?? opts.text ?? composerText.value).trim();
  if (!text) return;
  const isRetry = opts.retry !== undefined;
  const { follow } = opts;

  // A message sent during a turn waits for it. Following a turn already sent
  // never queues, and a retry has nothing to wait for.
  if (isSending.value && !follow) {
    if (isRetry) return;
    queuedMessages.value = [...queuedMessages.value, text];
    if (fromComposer) composerText.value = "";
    return;
  }

  isSending.value = true;
  statusText.value = isRetry ? "Retrying…" : "Thinking…";
  if (!isRetry && !follow) {
    messages.value = [...messages.value, { from: "web", text }];
    if (fromComposer) composerText.value = "";
  }

  let streamedText = "";
  let reasoning = "";
  let tools: ChatToolCall[] = [];
  streamingTurn.value = { text: "", tools, reasoning, approvals: [], retryText: text, isError: false, stopped: false };
  const update = (patch: Partial<StreamingTurn>) => {
    if (streamingTurn.value) streamingTurn.value = { ...streamingTurn.value, ...patch };
  };
  const approvals = () => streamingTurn.value?.approvals ?? [];

  let timedOut = false;
  let detached = false;
  let timeoutId: ReturnType<typeof setTimeout> | undefined;
  const controller = new AbortController();
  activeController = controller;
  activeTurnID = follow ?? "";
  const arm = () => {
    clearTimeout(timeoutId);
    timeoutId = setTimeout(() => {
      timedOut = true;
      controller.abort();
    }, STREAM_TIMEOUT_MS);
  };

  try {
    arm();
    if (!follow) {
      await turnHooks.before?.();
      const session = await ensureSession();
      const sent = await api.chatSend(session, { text, page: pageTag.value?.page, page_label: pageTag.value?.label });
      if (activeController === controller) activeTurnID = sent.id;
      // Stopped while the message was on its way: the turn exists now, so stop it.
      if (controller.signal.aborted) {
        void api.chatCancelTurn(sent.id).catch(() => {});
        throw new DOMException("stopped", "AbortError");
      }
    }

    const last = await readTurn(
      activeTurnID,
      controller.signal,
      (frame) => {
        if (epoch !== sessionEpoch) throw new DOMException("detached", "AbortError");
        switch (frame.type) {
          case "delta":
            streamedText += frame.text ?? "";
            update({ text: streamedText });
            break;
          case "reasoning":
            reasoning += frame.text ?? "";
            update({ reasoning });
            break;
          case "tool":
            tools = [...tools, frame];
            update({ tools });
            break;
          case "navigate":
            tools = [...tools, { path: frame.path, label: frame.label, text_offset: Array.from(streamedText).length }];
            update({ tools });
            break;
          case "approval":
            // A held action does not stop the turn: its card waits in the reply.
            if (frame.request_id) update({ approvals: [...approvals(), askOf(frame)] });
            break;
        }
      },
      () => {
        // Any bytes, including the server's keepalive, show the turn is alive.
        if (epoch === sessionEpoch) arm();
      },
    );
    if (epoch !== sessionEpoch) throw new DOMException("detached", "AbortError");
    if (last.type === "error") throw new Error(last.text);
    if (last.type === "cancelled") throw new DOMException("stopped", "AbortError");

    messages.value = [
      ...messages.value,
      { from: "assistant", text: streamedText || last.text || "", tool_calls: tools, approvals: approvals() },
    ];
    streamingTurn.value = null;
    statusText.value = "Ready";
    await refreshSessionsQuietly();
  } catch (err) {
    if (epoch !== sessionEpoch) {
      detached = true;
      return;
    }
    // What already streamed is kept; the stop or failure note follows it.
    let held = approvals();
    if (streamedText) {
      messages.value = [...messages.value, { from: "assistant", text: streamedText, tool_calls: tools, approvals: held }];
      tools = [];
      held = [];
    }
    const failure = err as Error;
    const stopped = failure.name === "AbortError" && !timedOut;
    streamingTurn.value = {
      text: stopped ? STOPPED_TEXT : failureText(failure, timedOut, tools),
      tools,
      reasoning,
      approvals: held,
      retryText: stopped ? undefined : text,
      isError: !stopped,
      stopped,
    };
    statusText.value = stopped ? "Stopped" : errors.chat.turn.failedStatus;
  } finally {
    clearTimeout(timeoutId);
    // Only the turn that still owns the controller clears the sending flag: a
    // detached turn must not unlock the composer for a turn already running in
    // the conversation now open.
    if (activeController === controller) {
      activeController = null;
      activeTurnID = "";
      isSending.value = false;
      if (detached) statusText.value = "Ready";
    }
    turnHooks.after?.();
  }
}

function failureText(failure: Error, timedOut: boolean, tools: ChatToolCall[]): string {
  if (timedOut) {
    const last = tools.filter((tool) => tool.name).at(-1);
    const step = last ? `, last step: ${last.name}` : "";
    return errors.chat.stream.timedOut(`${STREAM_TIMEOUT_MS / 60000} minutes${step}`);
  }
  if (failure instanceof TypeError) return errors.common.network;
  return describeError(failure, errors.chat.turn.failed);
}

export function stopTurn(): void {
  statusText.value = "Stopping…";
  const id = activeTurnID;
  // Without a turn yet, the abort stops the send. With one, the server stops
  // it and the stream ends on its cancelled event, keeping what was said.
  if (!id) {
    abortActiveTurn();
    return;
  }
  void api.chatCancelTurn(id).catch((err) => {
    sessionError.value = errors.chat.turn.stop(describeError(err, errors.common.unknown));
    abortActiveTurn();
  });
}

/**
 * Runs the first sessions read and aborts an in-flight turn when the dock
 * unmounts. The dock stays mounted while collapsed, so the conversation
 * survives a navigation.
 */
export function useChat(): void {
  onMounted(() => {
    refreshSessions().catch((err: Error) => {
      statusText.value = describeError(err, errors.chat.session.unavailable);
    });
  });
  onUnmounted(abortActiveTurn);
}
