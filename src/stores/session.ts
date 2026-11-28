import { defineStore } from "pinia";
import {
  onUnmounted,
  reactive,
  ref,
  watch,
} from "vue";

import { api, setAuthenticationStateHandler, subscribeEvents, type StreamFrame } from "../lib/api.ts";
import type { CapabilitySections } from "../lib/capabilities.ts";
import { reconnectDelay, type StreamState } from "../lib/stream-state.ts";
import { resourcesForTopic, type LiveResource } from "./live-events.ts";

/** The browser's session with the server: the live event stream, and which
 * sections this composition can back. */
export const useSessionStore = defineStore("session", () => {
  /**
   * The server's capability map. Null means nothing has been reported (an
   * older server, a failed read), and every surface stays visible: a page that
   * says "unavailable" is recoverable, one that silently vanished is not.
   */
  const sections = ref<CapabilitySections | null>(null);

  /** Asked once, after the shell is up: the nav paints immediately and loses
   * what this process cannot back a moment later. A failed read hides nothing.
   * Later callers await the same read, so a store deciding whether to issue an
   * instance-only call never races the answer. */
  let pendingCapabilities: Promise<void> | null = null;
  function loadCapabilities(): Promise<void> {
    if (sections.value) return Promise.resolve();
    pendingCapabilities ??= api
      .capabilities<{ sections?: CapabilitySections } | null>()
      .then((response) => {
        sections.value = response?.sections ?? null;
      })
      .catch(() => {
        // Offline or an older server: every section stays visible.
      })
      .finally(() => {
        pendingCapabilities = null;
      });
    return pendingCapabilities;
  }

  const streamState = ref<StreamState | "connecting">("connecting");
  const connectionRevision = ref(0);
  const revisions = reactive<Record<LiveResource, number>>({
    work: 0,
    chat: 0,
  });
  let unsubscribe: (() => void) | undefined;
  let cursor = "";
  let logsReaders = 0;
  const listeners = new Map<string, Set<(data: unknown) => void>>();

  function handleFrame(frame: StreamFrame, lastEventId: string): void {
    if (lastEventId) cursor = lastEventId;
    for (const resource of resourcesForTopic(frame.topic)) revisions[resource] += 1;
    for (const listener of listeners.get(frame.topic) ?? []) listener(frame.data);
  }

  // The browser retries a dropped stream itself, but a non-200 answer (the
  // backend restarting behind a proxy) closes it for good; reopen it then, or
  // the page reads "Disconnected" until a reload.
  let retryTimer: ReturnType<typeof setTimeout> | undefined;
  let retryAttempt = 0;
  // Views read their data on mount, so only a reconnect, which may have
  // missed events, moves connectionRevision.
  let connectedOnce = false;

  function connect(): void {
    clearTimeout(retryTimer);
    unsubscribe?.();
    streamState.value = "connecting";
    unsubscribe = subscribeEvents(handleFrame, (state) => {
      streamState.value = state;
      if (state === "live") {
        retryAttempt = 0;
        if (connectedOnce) connectionRevision.value += 1;
        connectedOnce = true;
      } else if (state === "unavailable") {
        retryTimer = setTimeout(connect, reconnectDelay(retryAttempt++));
      }
    }, cursor, logsReaders > 0);
  }

  function initialize(): void {
    if (unsubscribe) return;
    // An expired session reloads the document: the server answers a page
    // request without a session by sending the browser to sign in.
    setAuthenticationStateHandler((required) => {
      if (required) window.location.reload();
    });
    connect();
  }

  /** Subscriptions are local callbacks, not browser connections. Only Logs
   * changes the upstream topic set and intentionally reconnects the stream. */
  function subscribe(topic: string, listener: (data: unknown) => void): () => void {
    const callbacks = listeners.get(topic) ?? new Set<(data: unknown) => void>();
    callbacks.add(listener);
    listeners.set(topic, callbacks);
    if (topic === "logs" && ++logsReaders === 1) connect();
    return () => {
      callbacks.delete(listener);
      if (callbacks.size === 0) listeners.delete(topic);
      if (topic === "logs" && --logsReaders === 0) connect();
    };
  }

  return {
    sections,
    loadCapabilities,
    connectionRevision,
    revisions,
    streamState,
    initialize,
    subscribe,
  };
});

/** Re-read one mounted projection when SSE says its backend resource changed.
 * The first change loads at once; a burst then loads at most once per
 * intervalMs, and a hidden tab waits until it is visible again. */
export function useLiveResource(
  resource: LiveResource | null,
  load: () => void,
  intervalMs = 100,
): void {
  const live = useSessionStore();
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastRun = Number.NEGATIVE_INFINITY;
  let stale = false;
  const revision = () =>
    resource === null
      ? live.connectionRevision
      : [live.revisions[resource], live.connectionRevision];
  function run(): void {
    clearTimeout(timer);
    timer = undefined;
    stale = document.hidden;
    if (stale) return;
    lastRun = Date.now();
    load();
  }
  function request(): void {
    if (document.hidden) {
      stale = true;
      return;
    }
    if (timer !== undefined) return;
    const wait = lastRun + intervalMs - Date.now();
    if (wait <= 0) run();
    else timer = setTimeout(run, wait);
  }
  function visible(): void {
    if (!document.hidden && stale) request();
  }
  const stop = watch(revision, request);
  document.addEventListener("visibilitychange", visible);
  onUnmounted(() => {
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", visible);
    stop();
  });
}
