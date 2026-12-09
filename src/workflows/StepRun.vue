<script setup lang="ts">
import { computed, ref } from "vue";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CodeBlock, CodeBlockContent } from "@/components/ui/code-block";
import type { RunEntry } from "@/lib/api";
import { duration, emptyValue } from "@/lib/format";
import { stageStatusMeta } from "@/tasks/stage-rail";
import AgentTranscript from "./AgentTranscript.vue";
import type { StageRun } from "./workflow-runs";

/** What one stage of the watched run did: how it ended, what it recorded and,
 * for an agent, the conversation. */
const props = defineProps<{ stage: StageRun; entries: RunEntry[] }>();
const transcriptOpen = ref(true);

const meta = computed(() => stageStatusMeta(props.stage.status));
const talked = computed(() => props.entries.some((entry) => entry.kind === "model"));
// An agent's own steps are the transcript. Every other recorded step with a
// value or an error is listed by its name.
const recorded = computed(() =>
  props.entries.filter((entry) => entry.kind === "step" && (entry.error || !emptyValue(entry.value))),
);

function shown(entry: RunEntry): string {
  if (entry.error) return entry.error;
  const value = entry.value;
  return typeof value === "string" ? value : JSON.stringify(value, null, 2);
}
</script>

<template>
  <div class="space-y-4 text-label">
    <div v-if="stage.duration_ms != null || stage.target" class="flex flex-wrap items-center gap-2 text-caption text-fg-muted">
      <Badge :variant="meta.kind">{{ meta.label }}</Badge>
      <span v-if="stage.duration_ms != null">{{ duration(stage.duration_ms) }}</span>
      <span v-if="stage.target" class="font-mono">{{ stage.target.kind }} · {{ stage.target.id }}</span>
    </div>
    <p v-if="stage.summary" class="whitespace-pre-wrap text-fg-muted">{{ stage.summary }}</p>
    <p v-if="stage.error" class="rounded-md bg-danger-soft p-3 break-words whitespace-pre-wrap text-danger">{{ stage.error }}</p>
    <section v-if="talked" class="space-y-2">
      <Button
        type="button"
        variant="link"
        size="xs"
        class="px-0 text-caption font-medium uppercase text-fg-muted"
        :aria-expanded="transcriptOpen"
        @click="transcriptOpen = !transcriptOpen"
      >
        Transcript
      </Button>
      <AgentTranscript v-if="transcriptOpen" :entries="entries" />
    </section>
    <section v-for="entry in recorded" :key="entry.seq" class="space-y-1">
      <h4 class="font-mono text-caption font-medium text-fg-muted">{{ entry.name }}</h4>
      <CodeBlock size="sm" :variant="entry.error ? 'destructive' : 'default'">
        <CodeBlockContent wrap class="max-h-64">{{ shown(entry) }}</CodeBlockContent>
      </CodeBlock>
    </section>
  </div>
</template>
