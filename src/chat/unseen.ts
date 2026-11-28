import { computed, ref, watch } from "vue";

import { isLoadingSession, messages } from "./state";

/**
 * Counts the replies the operator has not seen. A reply is seen once the
 * conversation is open and scrolled to its end; one that lands before that,
 * such as an approved action's outcome while the dock is collapsed or the reader
 * is scrolled up, adds to the count until then.
 *
 * It counts replies by position, not by id: a streamed reply is appended
 * locally without an id and a later reload returns it with one, and that must
 * not count twice.
 */
const dockOpen = ref(false);
const atEnd = ref(false);
const seen = ref(0);

const total = computed(() => messages.value.filter((message) => message.from !== "web").length);
const viewing = computed(() => dockOpen.value && atEnd.value);

export const unseenCount = computed(() => Math.max(0, total.value - seen.value));

// Opening or switching a conversation loads it, which is not news; a reload
// that drops a message must also lower the mark so the next reply still counts.
watch(
  [total, viewing, isLoadingSession],
  ([count, watching, loading], [, , wasLoading]) => {
    if (watching || loading || wasLoading || count < seen.value) seen.value = count;
  },
  { immediate: true },
);

/** The dock reports whether the conversation is open above the composer. */
export function setDockOpen(open: boolean): void {
  dockOpen.value = open;
}

/** The scroller's jump button reports whether the reader is at the end. */
export function setAtEnd(end: boolean): void {
  atEnd.value = end;
}
