<script setup lang="ts">
import { computed } from "vue";
import { ChevronRight } from "@lucide/vue";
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
</script>

<template>
  <ReadError v-if="error && !health" :message="error" retry-label="Retry" @retry="$emit('retry')" />
  <div v-else-if="health && !problems.length" class="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-border bg-card px-4 py-3 text-label">
    <span class="flex items-center gap-2">
      <StatusDot tone="ok" />
      <span class="font-medium">Service running</span>
      <span class="font-mono text-caption text-fg-muted">{{ health.version }}</span>
    </span>
    <Button variant="ghost" size="xs" class="text-fg-muted hover:text-foreground" as-child>
      <RouterLink to="/settings/status" class="inline-flex items-center gap-0.5 hover:underline">
        <span>Status</span>
        <ChevronRight class="size-3.5" aria-hidden="true" />
      </RouterLink>
    </Button>
  </div>
  <Section v-else-if="health" title="Health" class="mb-0">
    <template #action>
      <Button variant="ghost" size="xs" class="text-fg-muted hover:text-foreground" as-child>
        <RouterLink to="/settings/status" class="inline-flex items-center gap-0.5 hover:underline">
          <span>Status</span>
          <ChevronRight class="size-3.5" aria-hidden="true" />
        </RouterLink>
      </Button>
    </template>
    <ItemGroup class="gap-0 divide-y divide-border">
      <Item v-for="problem in problems" :key="problem.key" as="li" size="xs" class="rounded-none border-0 px-0 py-2.5 first:pt-0 last:pb-0">
        <Badge variant="danger">unhealthy</Badge>
        <div class="min-w-0 flex-1">
          <p class="truncate font-medium font-mono">{{ problem.label }}</p>
          <p class="break-words text-caption text-fg-muted" :title="problem.cause">
            {{ problem.cause.split("\n")[0] }}<template v-if="problem.at"><span class="mx-1">·</span><Timestamp :at="problem.at" /></template>
          </p>
        </div>
      </Item>
    </ItemGroup>
  </Section>
</template>
