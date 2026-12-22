<script setup lang="ts">
import ActionError from "@/components/ui/action-error/ActionError.vue";
import { computed, onMounted, ref, watch } from "vue";
import { useRoute } from "vue-router";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DataTable, type DataTableColumn } from "@/components/ui/data-table";
import { Empty, EmptyDescription, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Input } from "@/components/ui/input";
import { ReadError } from "@/components/ui/read-error";
import { Section } from "@/components/ui/section";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Sheet, SheetContent, SheetHeader, SheetTitle } from "@/components/ui/sheet";
import { Skeleton } from "@/components/ui/skeleton";
import { Timestamp } from "@/components/ui/timestamp";
import { api, describeError, type EventRecord } from "@/lib/api";
import { errors } from "@/copy/errors";
import { LIST_PAGE_SIZE_DENSE } from "@/lib/page-sizes";
import { usePoll, useRead } from "@/lib/use-read";
import { useLiveResource } from "@/stores/session";
import EventDetail from "@/pages/events/components/EventDetail.vue";

const route = useRoute();
const ALL = "__all__";
const source = ref(ALL);
const declaredEventType = ref("");
const matched = ref(ALL);

const sources = useRead(() => api.eventSources());

// The list is a page at a time, newest first. The server says whether older
// events match beyond the page, never how many, so the count is what has been
// loaded and the wording says which fact it is.
const events = ref<EventRecord[]>([]);
const more = ref(false);
const loading = ref(false);
const error = ref("");
// A page the operator has since replaced is dropped when it lands.
let attempt = 0;
// Walking back means the operator is reading a stretch of history, so the live
// refresh leaves it alone until a filter or a reload starts again from the top.
const walked = ref(false);

async function load(next = false): Promise<void> {
  const mine = ++attempt;
  loading.value = true;
  try {
    const body = await api.events({
      limit: LIST_PAGE_SIZE_DENSE,
      offset: next ? events.value.length : 0,
      source_id: source.value === ALL ? undefined : source.value,
      declared_event_type: declaredEventType.value.trim() || undefined,
      matched: matched.value === ALL ? undefined : matched.value,
    });
    if (mine !== attempt) return;
    events.value = next ? [...events.value, ...(body.events ?? [])] : (body.events ?? []);
    more.value = body.more;
    walked.value = next;
    error.value = "";
  } catch (cause) {
    if (mine !== attempt) return;
    error.value = describeError(cause, errors.common.unknown);
  } finally {
    if (mine === attempt) loading.value = false;
  }
}
onMounted(() => {
  void load();
  void sources.reload();
});
watch([source, matched], () => void load());
useLiveResource(null, () => {
  if (!walked.value) void load();
});
usePoll(() => {
  if (!walked.value) void load();
});

const shown = computed(() =>
  more.value
    ? `Showing the newest ${events.value.length} events; older ones exist, and sorting covers only these.`
    : `Showing all ${events.value.length} matching events.`,
);

// ?event= opens one event above the list: a run links to the event it started from.
const linked = computed(() => String(route.query.event ?? ""));
const inspected = ref<EventRecord | null>(null);

const time = (at?: string) => (at ? Date.parse(at) : 0);
const columns: DataTableColumn<EventRecord>[] = [
  { id: "type", label: "Type", fixed: true, width: "auto", sort: (e) => e.declared_event_type },
  { id: "source", label: "Source", fixed: true, hide: "sm", width: "12rem", sort: (e) => e.source ?? "" },
  { id: "matched", label: "Trigger match", hide: "sm", width: "9rem", sort: (e) => (e.matched ? 1 : 0) },
  { id: "received", label: "Received", fixed: true, width: "7.5rem", sort: (e) => time(e.received_at) },
  { id: "occurred", label: "Occurred", hidden: true, width: "9rem", sort: (e) => time(e.occurred_at) },
  { id: "linked", label: "Same as", hidden: true, width: "10rem" },
];
</script>

<template>
  <div>
    <Section v-if="linked" title="Event"><EventDetail :id="linked" /></Section>
    <div class="mb-3 flex flex-wrap items-center gap-2">
      <Select v-model="source">
        <SelectTrigger size="sm" aria-label="Source"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem :value="ALL">All sources</SelectItem>
          <SelectItem v-for="s in sources.data.value ?? []" :key="s.id" :value="s.id">{{ s.label }}</SelectItem>
        </SelectContent>
      </Select>
      <Select v-model="matched">
        <SelectTrigger size="sm" aria-label="Trigger outcome"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem :value="ALL">Matched or not</SelectItem>
          <SelectItem value="true">Matched a trigger</SelectItem>
          <SelectItem value="false">Unmatched</SelectItem>
        </SelectContent>
      </Select>
      <form class="contents" @submit.prevent="load()">
        <Input v-model="declaredEventType" class="h-8 w-48" placeholder="Event type" aria-label="Event type" @change="load()" />
      </form>
    </div>
    <ReadError v-if="error && !events.length" :message="error" retry-label="Retry" @retry="load()" />
    <ActionError v-if="error && events.length" :message="error" class="mb-2 text-caption text-danger" />
    <div v-if="!events.length && loading" role="status" aria-label="Loading events" class="space-y-2"><Skeleton class="h-8 w-full" /><Skeleton class="h-8 w-full" /></div>
    <template v-else>
      <p v-if="events.length" class="mb-2 text-caption text-fg-muted">{{ shown }}</p>
      <div class="max-h-[34rem] overflow-y-auto">
        <DataTable
          :columns="columns"
          :rows="events"
          :row-key="(e) => e.id"
          storage-key="events"
          sticky-header
          :initial-sort="{ id: 'received', desc: true }"
        >
          <template #cell-received="{ row }"><Timestamp :at="row.received_at" /></template>
          <template #cell-source="{ row }">
            <span class="inline-flex min-w-0 items-center gap-1.5">
              <span v-if="row.source" class="truncate font-mono">{{ row.source }}</span>
              <span v-if="row.source && row.source_deleted" class="text-caption text-fg-subtle">(deleted)</span>
              <span v-if="!row.source" class="text-caption text-fg-subtle">No source</span>
            </span>
          </template>
          <template #cell-type="{ row }">
            <button
              type="button"
              class="text-left font-mono hover:underline focus-visible:outline-2 focus-visible:outline-ring"
              @click="inspected = row"
            >
              {{ row.declared_event_type }}
            </button>
            <span class="flex items-center gap-1 text-caption text-fg-muted sm:hidden"><span>{{ row.source || "No source" }}</span><span v-if="row.source_deleted">(deleted)</span></span>
          </template>
          <template #cell-matched="{ row }">
            <Badge v-if="row.matched" variant="ok">Matched</Badge>
            <span v-else class="text-caption text-fg-subtle">Unmatched</span>
          </template>
          <template #cell-occurred="{ row }"><Timestamp :at="row.occurred_at" /></template>
          <template #cell-linked="{ row }"><span class="font-mono text-caption text-fg-muted">{{ row.linked_to?.slice(0, 8) }}</span></template>
          <template #empty>
            <Empty>
              <EmptyHeader>
                <EmptyTitle>No events</EmptyTitle>
                <EmptyDescription v-if="!(sources.data.value ?? []).length">Add a source under Sources to receive events.</EmptyDescription>
              </EmptyHeader>
            </Empty>
          </template>
        </DataTable>
      </div>
      <Sheet :open="!!inspected" @update:open="(open) => { if (!open) inspected = null; }">
        <SheetContent class="w-full overflow-y-auto sm:max-w-xl">
          <SheetHeader>
            <SheetTitle class="font-mono">{{ inspected?.declared_event_type }}</SheetTitle>
          </SheetHeader>
          <div v-if="inspected" class="px-4 pb-6">
            <EventDetail :id="inspected.id" />
          </div>
        </SheetContent>
      </Sheet>
      <Button v-if="more" variant="outline" size="sm" class="mt-2" :disabled="loading" @click="load(true)">
        {{ loading ? "Loading…" : "Load older" }}
      </Button>
    </template>
  </div>
</template>
