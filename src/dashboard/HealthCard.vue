<script setup lang="ts">
import { computed } from "vue";
import { RouterLink } from "vue-router";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Item, ItemGroup } from "@/components/ui/item";
import { ReadError } from "@/components/ui/read-error";
import { Section } from "@/components/ui/section";
import { StatusDot } from "@/components/ui/status-dot";
import { Timestamp } from "@/components/ui/timestamp";
import type { SystemHealth } from "@/lib/api";

const props = defineProps<{ health?: SystemHealth; error: string }>();
defineEmits<{ retry: [] }>();

interface Problem {
  key: string;
  label: string;
  cause: string;
  at?: string;
}

// Only what is wrong is listed; a healthy part is the absence of a row.
const problems = computed<Problem[]>(() => {
  const h = props.health;
  if (!h) return [];
  return [
    ...(h.checks ?? []).filter((c) => !c.healthy).map((c) => ({ key: `check:${c.name}`, label: c.name, cause: c.error ?? "" })),
    ...(h.connectors ?? [])
      .filter((c) => !c.healthy)
      .map((c) => ({ key: `connector:${c.name}`, label: c.name, cause: c.error ?? "", at: c.failed_at })),
    ...(h.runner.healthy ? [] : [{ key: "runner", label: "runner", cause: h.runner.error ?? "", at: h.runner.error_at }]),
  ];
});
// What setup still wants, so the card can say what to do about it rather than
// only that it is unfinished.
const pendingSetup = computed(() => (props.health?.setup ?? []).filter((step) => !step.done));
</script>

<template>
  <ReadError v-if="error && !health" :message="error" retry-label="Retry" @retry="$emit('retry')" />
  <Section v-else-if="health" title="Health" class="mb-0">
    <template #action>
      <Button variant="ghost" size="sm" as-child><RouterLink to="/settings/status">Status</RouterLink></Button>
    </template>
    <p v-if="!problems.length" class="flex items-center gap-2 text-label">
      <StatusDot tone="ok" /><span>Service running</span>
      <span class="font-mono text-caption text-fg-muted">{{ health.version }}</span>
    </p>
    <ItemGroup v-if="problems.length || pendingSetup.length" class="mt-2">
      <Item v-for="problem in problems" :key="problem.key" as="li" variant="outline" size="xs">
        <Badge variant="danger">unhealthy</Badge>
        <div class="min-w-0 flex-1">
          <p class="truncate font-medium font-mono">{{ problem.label }}</p>
          <p class="break-words text-caption text-fg-muted" :title="problem.cause">
            {{ problem.cause.split("\n")[0] }}<template v-if="problem.at"><span class="mx-1">·</span><Timestamp :at="problem.at" /></template>
          </p>
        </div>
      </Item>
      <Item v-for="step in pendingSetup" :key="step.title" as="li" variant="outline" size="xs">
        <Badge variant="warn">Setup</Badge>
        <div class="min-w-0 flex-1">
          <p class="truncate font-medium">{{ step.title }}</p>
          <p v-if="step.detail" class="break-words text-caption text-fg-muted">{{ step.detail }}</p>
        </div>
        <Button v-if="step.path" size="xs" variant="outline" as-child><RouterLink :to="step.path">Finish</RouterLink></Button>
      </Item>
    </ItemGroup>
  </Section>
</template>
