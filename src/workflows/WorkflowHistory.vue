<script setup lang="ts">
import { computed, watch } from "vue";
import { RotateCcw } from "@lucide/vue";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ago } from "@/lib/format";
import UserReference from "@/org/UserReference.vue";
import { Timestamp } from "@/components/ui/timestamp";
import { cn } from "@/lib/utils";
import WorkflowCanvas from "./WorkflowCanvas.vue";
import WorkflowYaml from "./WorkflowYaml.vue";
import { stepMarks, type WorkflowRevision } from "./workflow-revisions";

const props = defineProps<{ revisions: WorkflowRevision[]; error?: string; loaded?: boolean; locked?: boolean }>();
/** The workflow as it is open now, edited here. */
const current = defineModel<string>("current", { required: true });
const emit = defineEmits<{ restore: [yaml: string]; retry: [] }>();
const selected = defineModel<number>("selected", { default: 0 });
const mode = defineModel<string>("mode", { default: "yaml" });

watch(
  () => props.revisions,
  (revisions) => {
    if (revisions.some((revision) => revision.version === selected.value)) return;
    // Open on the newest version that differs from what is open now.
    selected.value = (revisions.find((revision) => revision.yaml !== current.value) ?? revisions[0])?.version ?? 0;
  },
  { immediate: true },
);

const revision = computed(() => props.revisions.find((candidate) => candidate.version === selected.value));
const then = computed(() => revision.value?.yaml ?? null);
const identical = computed(() => then.value !== null && then.value === current.value);
const thenMarks = computed(() => (then.value === null ? {} : stepMarks(then.value, current.value, "removed")));
const nowMarks = computed(() => (then.value === null ? {} : stepMarks(current.value, then.value, "added")));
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
        <div class="mt-0.5 truncate px-3 pb-2 text-caption text-fg-muted" :title="item.at"><UserReference :id="item.actor" fallback="unknown" /> · <template v-if="item.source">{{ item.source }} · </template><Timestamp :at="item.at" /></div>
      </li>
      <!-- A failed reload says so even over an older list, which may be stale. -->
      <li v-if="error" class="px-3 py-2 text-label text-danger" role="alert">
        {{ error }} <Button variant="link" size="xs" class="px-0" @click="emit('retry')">Retry</Button>
      </li>
      <li v-else-if="!revisions.length && !loaded" class="px-3 py-2 text-label text-fg-muted">Loading…</li>
      <li v-else-if="!revisions.length" class="px-3 py-2 text-label text-fg-muted">No recorded changes</li>
    </ol>
    <!-- Below md the list above is hidden: one select picks the revision. -->
    <Select v-if="revisions.length" :model-value="String(selected)" @update:model-value="selected = Number($event)">
      <SelectTrigger class="w-full md:hidden" aria-label="Revision"><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem v-for="item in revisions" :key="item.version" :value="String(item.version)">v{{ item.version }} · {{ item.change }} · {{ ago(item.at) }}</SelectItem>
      </SelectContent>
    </Select>
    <div v-if="revision" class="text-caption text-fg-muted md:hidden"><UserReference :id="revision.actor" fallback="unknown" /></div>
    <div class="flex min-h-0 flex-col gap-2">
      <div v-if="revision" class="flex items-center gap-2 max-md:flex-wrap">
        <Tabs v-model="mode"><TabsList><TabsTrigger value="yaml">YAML</TabsTrigger><TabsTrigger value="canvas">Canvas</TabsTrigger></TabsList></Tabs>
        <Button type="button" size="sm" variant="outline" class="ml-auto" :disabled="then === null || identical || locked" :title="then === null ? 'Workflow removed' : undefined" @click="emit('restore', then!)">
          <RotateCcw data-icon="inline-start" /> Restore this version</Button>
      </div>
      <div v-if="revision && mode === 'canvas'" class="grid min-h-0 flex-1 gap-3 max-md:flex-none md:grid-cols-2">
        <Empty v-if="then === null"><EmptyHeader><EmptyTitle>Workflow removed in this revision.</EmptyTitle></EmptyHeader></Empty>
        <div v-else class="flex min-h-0 flex-col gap-1">
          <span class="text-caption font-medium uppercase text-fg-muted">v{{ revision.version }}</span>
          <div class="min-h-0 flex-1 max-md:h-72 max-md:flex-none"><WorkflowCanvas :yaml="then" :marks="thenMarks" /></div>
        </div>
        <div class="flex min-h-0 flex-col gap-1">
          <span class="text-caption font-medium uppercase text-fg-muted">Current</span>
          <div class="min-h-0 flex-1 max-md:h-72 max-md:flex-none"><WorkflowCanvas :yaml="current" :marks="nowMarks" /></div>
        </div>
      </div>
      <WorkflowYaml v-else v-model="current" :against="then" :readonly="locked" class="flex-1" />
    </div>
  </div>
</template>
