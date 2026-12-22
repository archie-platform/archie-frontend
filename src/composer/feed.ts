import { computed, ref } from "vue";

import { api, describeError, type ComposerMessage } from "@/lib/api";
import { errors } from "@/copy/errors";
import { reconnectDelay } from "@/lib/stream-state";

/**
 * What Archie tells people through the composer channel: notifications and
 * approval requests a run sends, and the answers recorded beside them.
 *
 * The server keeps the rows; the list is the newest page and the stream only
 * says when to read again. The last seq the operator has opened is kept per
 * browser, since the server holds no read state.
 */

const SEEN_KEY = "archie.composer.seen";

function readSeen(): number {
  try {
    const value = Number(localStorage.getItem(SEEN_KEY) ?? "0");
    return Number.isFinite(value) && value > 0 ? value : 0;
  } catch {
    return 0;
  }
}

export const messages = ref<ComposerMessage[]>([]);
export const error = ref("");
export const loading = ref(true);
const seen = ref(readSeen());

export const unread = computed(() =>
  messages.value.filter((message) => (typeof message.read === "boolean" ? !message.read : message.seq > seen.value)).length,
);

/** Opens every message currently listed, and records the read cursor on the
 * server (falling back to local storage for the current browser). */
export function markSeen(): void {
  const newest = messages.value.reduce((max, message) => Math.max(max, message.seq), 0);
  if (!newest) return;
  if (newest > seen.value) {
    seen.value = newest;
    try {
      localStorage.setItem(SEEN_KEY, String(seen.value));
    } catch {
      // A browser that refuses storage still keeps the mark for this tab.
    }
  }
  messages.value = messages.value.map((message) => (message.seq <= newest ? { ...message, read: true } : message));
  void api.markComposerRead(newest).catch(() => undefined);
}

let lastSeq = 0;
let reading = false;
let again = false;

function merge(rows: ComposerMessage[]): void {
  if (!rows.length) return;
  const bySeq = new Map(messages.value.map((message) => [message.seq, message]));
  for (const row of rows) bySeq.set(row.seq, row);
  messages.value = [...bySeq.values()].sort((a, b) => a.seq - b.seq);
  for (const row of rows) lastSeq = Math.max(lastSeq, row.seq);
}

/** read loads the newest page, or the messages after the seq already held. */
export async function reload(): Promise<void> {
  if (reading) {
    again = true;
    return;
  }
  reading = true;
  try {
    merge((await api.composerMessages(lastSeq || undefined)) ?? []);
    error.value = "";
  } catch (cause) {
    error.value = describeError(cause, errors.common.unknown);
  } finally {
    reading = false;
    loading.value = false;
    if (again) {
      again = false;
      void reload();
    }
  }
}

let source: EventSource | null = null;
let retry: ReturnType<typeof setTimeout> | undefined;
let attempt = 0;

function connect(): void {
  source?.close();
  source = new EventSource("/api/composer/stream");
  source.onopen = () => {
    attempt = 0;
    // A reconnect may have missed frames; read from the seq already held.
    if (lastSeq) void reload();
  };
  source.onerror = () => {
    // The browser retries a dropped stream itself; a non-200 answer closes it
    // for good, so reopen it then.
    if (source?.readyState !== EventSource.CLOSED) return;
    source.close();
    retry = setTimeout(connect, reconnectDelay(attempt++));
  };
  source.onmessage = () => void reload();
}

export function startComposer(): void {
  void reload();
  connect();
}

export function stopComposer(): void {
  clearTimeout(retry);
  source?.close();
  source = null;
}
