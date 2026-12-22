<script setup lang="ts">
import { computed, watch } from "vue";
import { RotateCcw } from "@lucide/vue";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ReadError } from "@/components/ui/read-error";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { ago } from "@/lib/format";
import UserReference from "@/org/UserReference.vue";
import { Timestamp } from "@/components/ui/timestamp";
import { cn } from "@/lib/utils";
import WorkflowScript from "./WorkflowScript.vue";
import type { WorkflowRevision } from "./workflow-revisions";

const props = defineProps<{ revisions: WorkflowRevision[]; error?: string; loaded?: boolean; locked?: boolean }>();
/** The workflow as it is open now, edited here. */
const current = defineModel<string>("current", { required: true });
const emit = defineEmits<{ restore: [body: string]; retry: [] }>();
const selected = defineModel<number>("selected", { default: 0 });

watch(
  () => props.revisions,
  (revisions) => {
    if (revisions.some((revision) => revision.version === selected.value)) return;
    // Open on the newest version that differs from what is open now.
    selected.value = (revisions.find((revision) => revision.body !== current.value) ?? revisions[0])?.version ?? 0;
  },
  { immediate: true },
);

const revision = computed(() => props.revisions.find((candidate) => candidate.version === selected.value));
const then = computed(() => revision.value?.body ?? null);
const identical = computed(() => then.value !== null && then.value === current.value);
const CHANGE_VARIANTS = { added: "default", edited: "secondary", removed: "destructive" } as const;
</script>

<template>
  <div class="flex flex-col gap-3 md:grid md:h-[calc(100dvh-17rem)] md:min-h-[26rem] md:grid-cols-[18rem_1fr]">
    <ol :class="cn('min-h-0 divide-y divide-border overflow-y-auto rounded-lg border border-border', revisions.length && 'max-md:hidden')" aria-label="Revisions">
      <li v-for="item in revisions" :key="item.version">
        <button
          type="button"
          class="block w-full px-3 pt-2 text-left hover:bg-secondary"
          :class="item.version === selected && 'bg-secondary'"
          :aria-current="item.version === selected"
          @click="selected = item.version"
        >
          <span class="flex items-center gap-2 text-label">
            <span class="font-mono text-caption text-fg-subtle">v{{ item.version }}</span>
            <Badge :variant="CHANGE_VARIANTS[item.change]">{{ item.change }}</Badge>
          </span>
        </button>
        <div class="mt-0.5 truncate px-3 pb-2 text-caption text-fg-muted" :title="item.at">
          <UserReference :id="item.actor" fallback="unknown" /> · <template v-if="item.source">{{ item.source }} · </template><Timestamp :at="item.at" />
        </div>
      </li>
      <!-- A failed reload says so even over an older list, which may be stale. -->
      <li v-if="error" class="px-3 py-2">
        <ReadError :message="error" retry-label="Retry" @retry="emit('retry')" />
      </li>
      <li v-else-if="!revisions.length && !loaded" class="px-3 py-2 text-label text-fg-muted">Loading…</li>
      <li v-else-if="!revisions.length" class="px-3 py-2 text-label text-fg-muted">No recorded changes</li>
    </ol>
    <!-- Below md the list above is hidden: one select picks the revision. -->
    <Select v-if="revisions.length" :model-value="String(selected)" @update:model-value="selected = Number($event)">
      <SelectTrigger class="w-full md:hidden" aria-label="Revision"><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem v-for="item in revisions" :key="item.version" :value="String(item.version)">
          v{{ item.version }} · {{ item.change }} · {{ ago(item.at) }}
        </SelectItem>
      </SelectContent>
    </Select>
    <div v-if="revision" class="text-caption text-fg-muted md:hidden"><UserReference :id="revision.actor" fallback="unknown" /></div>
    <div class="flex min-h-0 flex-col gap-2">
      <div v-if="revision" class="flex items-center gap-2 max-md:flex-wrap">
        <span v-if="revisions.length === 1" class="text-caption text-fg-muted">Initial version (<span class="font-mono">v{{ revision.version }}</span>)</span>
        <span v-else class="text-caption text-fg-muted">Comparing against <span class="font-mono">v{{ revision.version }}</span></span>
        <Button
          v-if="revisions.length > 1"
          type="button"
          size="sm"
          variant="outline"
          class="ml-auto"
          :disabled="then === null || identical || locked"
          :title="then === null ? 'Workflow removed' : undefined"
          @click="emit('restore', then!)"
        >
          <RotateCcw data-icon="inline-start" /> Restore this version
        </Button>
      </div>
      <Empty v-if="revision && then === null"><EmptyHeader><EmptyTitle>Workflow removed in this revision.</EmptyTitle></EmptyHeader></Empty>
      <WorkflowScript v-else v-model="current" :against="revisions.length > 1 ? then : null" :readonly="locked" class="flex-1" />
    </div>
  </div>
</template>
