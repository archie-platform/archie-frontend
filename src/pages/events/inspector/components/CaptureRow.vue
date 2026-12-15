<script setup lang="ts">
import { ChevronRight } from "@lucide/vue";
import { computed } from "vue";

import { Badge } from "@/components/ui/badge";
import { TableCell, TableRow } from "@/components/ui/table";
import { Timestamp } from "@/components/ui/timestamp";
import { eventTypes } from "@/pages/events/inspector/lib/event-type-state";
import { captureIdentity } from "@/pages/events/inspector/lib/event-types";
import { captureSignature } from "@/pages/events/inspector/lib/capture-signature";
import { selected, type Capture } from "@/pages/events/inspector/lib/state";

/**
 * One captured event. The row is the control, not a button sitting in one
 * cell: selecting is the row's whole job, and a keyboard user has to reach what
 * a mouse user clicks -- which is why it is focusable and both Enter and Space
 * select it.
 */
const props = defineProps<{ capture: Capture }>();

const identity = computed(() =>
  captureIdentity(props.capture, eventTypes.value),
);

const signature = computed(() => captureSignature(props.capture));
const isSelected = computed(() => selected.value?.id === props.capture.id);

// The name is set here because role="button" makes the cells presentational:
// what a screen reader reads is this, not five unrelated columns.
const label = computed(
  () =>
    `Show the payload received from ${props.capture.source || "an unknown source"}`,
);

function open(): void {
  selected.value = props.capture;
}
</script>

<template>
  <TableRow
    :data-state="isSelected ? 'selected' : undefined"
    class="cursor-pointer"
    @click="open"
  >
    <TableCell class="font-mono">
      <button
        type="button"
        class="block max-w-32 truncate rounded-sm text-left focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring sm:max-w-44"
        :title="props.capture.source || undefined"
        :aria-label="label"
        :aria-current="isSelected ? 'true' : undefined"
        @click.stop="open"
      >{{ props.capture.source || "(unknown)" }}</button>
    </TableCell>
    <TableCell><Timestamp :at="props.capture.received_at" /></TableCell>
    <!-- An unidentified capture is never dispatched. -->
    <TableCell>
      <div class="flex flex-wrap items-center gap-1">
        <Badge :variant="identity.identified ? 'ok' : 'warn'" class="max-w-40">
          <span class="truncate">{{ identity.label }}</span>
        </Badge>
        <Badge :variant="signature.kind">{{ signature.label }}</Badge>
      </div>
    </TableCell>
    <TableCell class="hidden font-mono md:table-cell">{{
      props.capture.content_type || "–"
    }}</TableCell>
    <TableCell class="text-right">
      <ChevronRight class="size-4 text-fg-subtle" />
    </TableCell>
  </TableRow>
</template>
