<script setup lang="ts">
import { computed, ref } from "vue";
import { BookOpen, ChevronRight } from "@lucide/vue";

import CodeView from "@/base/CodeView.vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { MetadataList } from "@/components/ui/metadata-list";
import { Section } from "@/components/ui/section";
import type { WorkflowPrimitive } from "@/lib/api";
import ScheduleList from "@/pages/events/components/ScheduleList.vue";
import TriggerList from "@/pages/events/components/TriggerList.vue";
import type { WorkflowDefinitionEntry } from "@/stores/workflows";
import { stepIcon } from "./step-icons";

const props = defineProps<{
  workflow: string;
  definition?: WorkflowDefinitionEntry;
  dirty?: boolean;
  primitives: WorkflowPrimitive[];
  declarations: string;
}>();

const primitivesOpen = ref(false);
const declarationsOpen = ref(false);
const triggersOpen = ref(false);

const inputRows = computed(() =>
  Object.entries(props.definition?.inputs ?? {}).map(([name, spec]) => ({
    label: name,
    value: spec.required ? `${spec.type}, required` : spec.type,
    mono: true,
  })),
);

const outputRows = computed(() =>
  Object.entries(props.definition?.outputs ?? {}).map(([name, spec]) => ({
    label: name,
    value: spec.required ? `${spec.type}, required` : spec.type,
    mono: true,
  })),
);

const usesBadges = computed(() => {
  const u = props.definition?.uses;
  if (!u) return [];
  const items: { label: string; kind: string }[] = [];
  for (const a of u.agents ?? []) items.push({ kind: "agent", label: `agent:${a}` });
  for (const a of u.read_only_agents ?? []) items.push({ kind: "read_only_agent", label: `read-only:${a}` });
  for (const a of u.actions ?? []) items.push({ kind: "action", label: a });
  for (const c of u.channels ?? []) items.push({ kind: "channel", label: `channel:${c}` });
  for (const w of u.workflows ?? []) items.push({ kind: "workflow", label: `workflow:${w}` });
  if (u.memory) items.push({ kind: "flag", label: "memory" });
  if (u.sandbox) items.push({ kind: "flag", label: "sandbox" });
  if (u.decide) items.push({ kind: "flag", label: "decide" });
  if (u.proposals) items.push({ kind: "flag", label: "proposals" });
  return items;
});
</script>

<template>
  <aside class="flex min-w-0 flex-col gap-3 lg:max-h-[calc(100dvh-10rem)] lg:overflow-y-auto">
    <Section v-if="definition" title="Published specification">
      <div class="space-y-3 text-label">
        <p v-if="dirty" class="text-caption text-fg-muted">Unpublished edits in draft; metadata updates on publish.</p>
        <p v-if="definition.description" class="whitespace-pre-wrap text-fg-muted">{{ definition.description }}</p>
        <div class="flex flex-wrap items-center gap-2 text-caption">
          <span class="text-fg-muted">Repository</span>
          <Badge variant="outline" class="font-mono">{{ definition.repository || "required" }}</Badge>
        </div>
        <div v-if="inputRows.length" class="space-y-1">
          <p class="text-caption font-medium text-fg-muted">Inputs</p>
          <MetadataList :rows="inputRows" />
        </div>
        <div v-if="outputRows.length" class="space-y-1">
          <p class="text-caption font-medium text-fg-muted">Outputs</p>
          <MetadataList :rows="outputRows" />
        </div>
        <div v-if="usesBadges.length" class="space-y-1.5">
          <p class="text-caption font-medium text-fg-muted">Capabilities</p>
          <div class="flex flex-wrap gap-1.5">
            <Badge v-for="item in usesBadges" :key="item.label" variant="secondary" class="font-mono">{{ item.label }}</Badge>
          </div>
        </div>
        <div v-if="definition.steps?.length" class="space-y-1">
          <p class="text-caption font-medium text-fg-muted">Summary</p>
          <ul class="list-disc space-y-0.5 pl-4 text-caption text-fg-muted">
            <li v-for="(line, i) in definition.steps" :key="i">{{ line }}</li>
          </ul>
        </div>
      </div>
    </Section>

    <Collapsible v-model:open="triggersOpen" class="rounded-lg border border-border bg-card">
      <CollapsibleTrigger as-child>
        <Button type="button" variant="ghost" class="group flex w-full items-center justify-between px-4 py-3 text-left text-label font-medium">
          <span>Triggers</span>
          <ChevronRight class="size-4 text-fg-muted transition-transform group-data-[state=open]/button:rotate-90" />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent class="border-t border-border p-3">
        <TriggerList :workflow="workflow" />
        <ScheduleList :workflow="workflow" class="mt-3" />
      </CollapsibleContent>
    </Collapsible>

    <Collapsible v-model:open="primitivesOpen" class="rounded-lg border border-border bg-card">
      <CollapsibleTrigger as-child>
        <Button type="button" variant="ghost" class="group flex w-full items-center justify-between px-4 py-3 text-left text-label font-medium">
          <span class="flex items-center gap-2"><BookOpen class="size-4 text-fg-muted" />Primitives reference</span>
          <ChevronRight class="size-4 text-fg-muted transition-transform group-data-[state=open]/button:rotate-90" />
        </Button>
      </CollapsibleTrigger>
      <CollapsibleContent class="space-y-3 border-t border-border p-3">
        <ul v-if="primitives.length" class="divide-y divide-border">
          <li v-for="p in primitives" :key="p.name" class="py-2 first:pt-0 last:pb-0">
            <div class="flex items-center gap-2">
              <component :is="stepIcon(p.name)" class="size-3.5 shrink-0 text-fg-muted" />
              <span class="font-mono text-caption font-medium">tools.{{ p.name }}</span>
              <span class="text-caption text-fg-subtle">{{ p.title }}</span>
            </div>
            <p class="mt-0.5 text-caption text-fg-muted">{{ p.description }}</p>
          </li>
        </ul>
        <p v-else class="text-caption text-fg-muted">No primitives loaded.</p>
        <Collapsible v-if="declarations" v-model:open="declarationsOpen">
          <CollapsibleTrigger as-child>
            <Button type="button" variant="outline" size="sm" class="group w-full justify-between">
              <span>TypeScript declarations</span>
              <ChevronRight class="size-4 text-fg-muted transition-transform group-data-[state=open]/button:rotate-90" />
            </Button>
          </CollapsibleTrigger>
          <CollapsibleContent class="mt-2">
            <CodeView :code="declarations" lang="typescript" class="max-h-96 overflow-y-auto" />
          </CollapsibleContent>
        </Collapsible>
      </CollapsibleContent>
    </Collapsible>
  </aside>
</template>
