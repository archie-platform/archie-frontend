<script setup lang="ts">
definePage({
  name: "events-inspector",
  meta: {
    label: "Inspector",
    description: "Captured webhooks and the event types they match.",
    navPath: "/events",
    section: "captures",
  },
});

import { breakpointsTailwind, useBreakpoints } from "@vueuse/core";
import { onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import { Badge } from "@/components/ui/badge";
import EventsFrame from "@/pages/events/components/EventsFrame.vue";
import CaptureDetail from "@/pages/events/inspector/components/CaptureDetail.vue";
import CapturesCard from "@/pages/events/inspector/components/CapturesCard.vue";
import EventTypesCard from "@/pages/events/inspector/components/EventTypesCard.vue";
import { loadEventTypes } from "@/pages/events/inspector/lib/event-type-state";
import { captures, enabled as captureEnabled, load, loading as captureLoading, selectById, selectNewest, selected } from "@/pages/events/inspector/lib/state";

/**
 * Event inspector: recent inbound events, newest first, with the selected
 * event's payload read beside the list rather than over it -- see
 * docs/prds/event-capture-storage.md for what the backend guarantees
 * (retention, redaction, disk bounds).
 *
 * The selection lives in the address bar (`?capture=7`): a row an operator is
 * reading survives a reload and can be linked to. Selecting is a `replace`, not
 * a push, so walking the list adds no history entries to back out through.
 * Narrow screens stack the pane under the list.
 *
 * The pane is capped by the list it sits beside and by the room the window has
 * for it -- never by its own content, which a payload has plenty of. Both of
 * those are sizes the pane does not influence, so filling the cap cannot feed
 * back into it; the page therefore stays as tall as the list, however large the
 * payload.
 */

const route = useRoute();
const router = useRouter();

const listColumn = ref<HTMLElement | null>(null);
const paneCap = ref<number | null>(null);

// The same breakpoint the grid states in its classes: one layout decision,
// expressed twice because CSS cannot hand it to script.
const stacked = useBreakpoints(breakpointsTailwind).smaller("lg");

// Below the frame: the room left under the pane's own top edge. A margin
// rather than a measured padding on purpose -- being a few pixels out costs a
// few pixels, where measuring it from a frame that grows with its content
// costs a runaway height.
const FLOOR_MARGIN = 24;
// A short list must not shrink the payload to a keyhole, so the pane keeps a
// readable height below the list's own.
const MIN_PANE = 480;

function measure(): void {
  const column = listColumn.value;
  if (stacked.value || !column) {
    paneCap.value = null;
    return;
  }
  const rect = column.getBoundingClientRect();
  const listHeight = rect.height;
  const room = window.innerHeight - rect.top - FLOOR_MARGIN;
  paneCap.value = Math.max(MIN_PANE, Math.min(listHeight || MIN_PANE, room));
}

let observer: ResizeObserver | null = null;

onMounted(async () => {
  measure();
  if (listColumn.value) {
    observer = new ResizeObserver(measure);
    observer.observe(listColumn.value);
  }
  window.addEventListener("resize", measure);

  await Promise.all([load(), loadEventTypes()]);
  // The URL names a selection before the window is read, so the restore waits
  // for the list; an id it no longer holds falls back to the newest capture,
  // which is what a page opened with nothing named starts on too.
  const named = String(route.query.capture ?? "");
  if (named && selectById(named)) return;
  selectNewest();
});

onBeforeUnmount(() => {
  observer?.disconnect();
  window.removeEventListener("resize", measure);
});
watch(stacked, measure);

watch(selected, (capture) => {
  const query = { ...route.query };
  if (capture) query.capture = String(capture.id);
  else delete query.capture;
  void router.replace({ query });
});
</script>

<template>
  <EventsFrame title="Inspector">
    <template #actions>
      <Badge v-if="!captureLoading && !captureEnabled" variant="warn">Capture off</Badge>
    </template>
    <!-- Split only when there is a capture to show beside the list. -->
    <div
      class="grid min-w-0 items-start gap-4"
      :class="captures.length ? 'lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]' : ''"
    >
      <div ref="listColumn" class="min-w-0">
        <CapturesCard />
      </div>
      <CaptureDetail :max-height="paneCap" />
    </div>
    <div class="mt-4">
      <EventTypesCard />
    </div>
  </EventsFrame>
</template>
