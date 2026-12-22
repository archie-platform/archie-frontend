<script setup lang="ts">
import { computed, onMounted } from "vue";
import { RouterLink, useRoute } from "vue-router";

import PageHeader from "@/base/PageHeader.vue";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CodeBlockCopyButton } from "@/components/ui/code-block";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { MetadataList } from "@/components/ui/metadata-list";
import { ReadError } from "@/components/ui/read-error";
import { Section } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { Timestamp } from "@/components/ui/timestamp";
import { api } from "@/lib/api";
import { useDetailName } from "@/lib/detail-name";
import { scopeLabel } from "@/lib/scope";
import { statusKindOf } from "@/lib/status";
import { useRead } from "@/lib/use-read";

definePage({
  name: "controls-guard",
  meta: {
    label: "Guard",
    nav: false,
    navPath: "/controls/guards",
    section: "controls",
  },
});

const route = useRoute("controls-guard");
const id = computed(() => String(route.params.id));

const { data, error, reload } = useRead(() => api.guards());
onMounted(() => void reload());

const guard = computed(() => {
  const list = data.value?.items ?? [];
  return list.find((j) => j.installation_id === id.value || j.name === id.value) ?? null;
});
useDetailName(() => guard.value?.name);

/** The server names a guard's status and what to show for it, so the page
 * shows its label rather than deriving one of its own. */
const statusShown = computed(() => {
  const g = guard.value;
  if (!g) return { label: "", kind: "idle" as const };
  const known = data.value?.statuses?.find((s) => s.value === g.status);
  return { label: known?.label ?? g.status, kind: statusKindOf(known?.tone ?? "idle") };
});
const statusLabel = computed(() => statusShown.value.label);
const statusVariant = computed(() => statusShown.value.kind);

const details = computed(() => {
  const g = guard.value;
  if (!g) return [];
  const showVersion = !!g.version && g.version !== "(devel)";
  return [
    { label: "Kind", value: g.built_in ? "Built-in" : "Extension" },
    { label: "Mode", value: g.advisory ? "Advisory" : "Enforcing" },
    { label: "Status", value: statusLabel.value },
    ...(g.package ? [{ label: "Package", value: g.package, mono: true }] : []),
    ...(showVersion ? [{ label: "Version", value: g.version, mono: true }] : []),
    ...(g.scope ? [{ label: "Scope", value: scopeLabel(g.scope) }] : []),
    ...(g.installation_id ? [{ label: "Installation", value: g.installation_id, mono: true }] : []),
    ...(g.digest ? [{ label: "Digest", value: g.digest, mono: true, copy: true }] : []),
  ];
});

const settingsEntries = computed(() => {
  const g = guard.value;
  if (!g?.settings) return [];
  const labels = new Map((g.settings_schema ?? []).map((f) => [f.key, f.label || f.key]));
  return Object.entries(g.settings).map(([key, value]) => ({
    label: labels.get(key) ?? key,
    value,
    mono: true,
  }));
});
</script>

<template>
  <div>
    <PageHeader :title="guard?.name ?? id">
      <template #actions>
        <Button as-child variant="outline" size="sm"><RouterLink to="/controls/guards">All guards</RouterLink></Button>
        <Button
          v-if="guard && !guard.built_in && guard.installation_id"
          as-child
          size="sm"
        ><RouterLink :to="{ path: '/settings/extensions', query: { tab: 'installations', configure: guard.installation_id } }">Configure</RouterLink></Button>
      </template>
    </PageHeader>

    <ReadError v-if="error" :message="error" retry-label="Retry" @retry="reload" />
    <Skeleton v-else-if="!data" class="h-32 w-full" />
    <Empty v-else-if="!guard">
      <EmptyHeader><EmptyTitle>Guard not found</EmptyTitle></EmptyHeader>
    </Empty>
    <div v-else class="space-y-4">
      <div class="flex flex-wrap items-center gap-2">
        <Badge :variant="guard.advisory ? 'idle' : 'ok'" :title="guard.latest?.advisory_reason || undefined">{{ guard.advisory ? "Advisory" : "Enforcing" }}</Badge>
        <Badge :variant="statusVariant">{{ statusLabel }}</Badge>
        <Badge v-if="guard.built_in" variant="outline">Built-in</Badge>
        <Badge v-if="guard.scope" variant="outline">{{ scopeLabel(guard.scope) }}</Badge>
      </div>

      <Alert v-if="guard.error" variant="destructive">
        <AlertDescription>{{ guard.error }}</AlertDescription>
      </Alert>

      <Section title="Details">
        <MetadataList :rows="details">
          <template #value="{ row }">
            <span v-if="row.copy && row.value" class="flex items-center gap-1.5">
              <span class="min-w-0 [overflow-wrap:anywhere]">{{ row.value }}</span>
              <CodeBlockCopyButton :value="row.value" class="size-6 shrink-0" />
            </span>
            <template v-else>{{ row.value }}</template>
          </template>
        </MetadataList>
      </Section>

      <Section title="Last evaluation">
        <template v-if="guard.latest">
          <div class="flex flex-wrap items-center gap-2 text-caption">
            <Timestamp v-if="guard.latest.at" :at="guard.latest.at" />
            <span v-if="guard.latest.model" class="font-mono">{{ guard.latest.model }}</span>
            <Badge v-if="guard.latest.answer" variant="outline">{{ guard.latest.answer }}</Badge>
            <Badge v-if="guard.latest.trusted === false" variant="warn">Not trusted</Badge>
          </div>
          <p v-if="guard.latest.advisory_reason" class="mt-2 text-caption text-fg-muted">{{ guard.latest.advisory_reason }}</p>
        </template>
        <Empty v-else>
          <EmptyHeader><EmptyTitle>No evaluations yet</EmptyTitle></EmptyHeader>
        </Empty>
      </Section>

      <Section v-if="settingsEntries.length" title="Settings">
        <MetadataList :rows="settingsEntries" />
      </Section>
    </div>
  </div>
</template>
