<script setup lang="ts">
import { computed } from "vue";
import { Timeline, TimelineConnector, TimelineDescription, TimelineItem, TimelineMarker, TimelineTime, TimelineTitle } from "@ui-sdk/vue/timeline";

import { Alert, AlertDescription, AlertTitle } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import type { CatalogueChange, CatalogueEntry } from "@/lib/api";
import { addedAuthority } from "@/pages/settings/extensions/lib/authority";
import { changeHistory } from "@/pages/settings/extensions/lib/catalogue-preview";

const props = defineProps<{ entry: CatalogueEntry }>();

const history = computed(() => changeHistory(props.entry));
const target = computed(() => (props.entry.update_available ? props.entry.versions?.find((v) => v.version === props.entry.latest) : undefined));
const authority = computed(() => (target.value ? addedAuthority(target.value.added_grants) : []));
const requiredSettings = computed(() => {
  const latest = target.value;
  if (!latest) return [];
  return (latest.added_settings ?? [])
    .filter((added) => added.required)
    .map((added) => (latest.settings ?? []).find((field) => field.key === added.key)?.label || added.key);
});

const KINDS: Record<CatalogueChange["kind"], { label: string; tone: string }> = {
  added: { label: "Added", tone: "text-ok" },
  changed: { label: "Changed", tone: "text-fg-muted" },
  fixed: { label: "Fixed", tone: "text-info" },
  security: { label: "Security", tone: "text-warn" },
  removed: { label: "Removed", tone: "text-danger" },
};

function released(date: string): string {
  return new Date(`${date}T00:00:00Z`).toLocaleDateString(undefined, { dateStyle: "medium", timeZone: "UTC" });
}
</script>

<template>
  <div class="space-y-3">
    <Alert v-if="authority.length" variant="warn">
      <AlertTitle>New authority in {{ target?.version }}</AlertTitle>
      <AlertDescription>
        <p v-for="line in authority" :key="line">{{ line }}</p>
      </AlertDescription>
    </Alert>
    <Alert v-if="requiredSettings.length">
      <AlertTitle>New required {{ requiredSettings.length === 1 ? "setting" : "settings" }}</AlertTitle>
      <AlertDescription>{{ requiredSettings.join(", ") }} must be set before {{ target?.version }} can start.</AlertDescription>
    </Alert>

    <Timeline :aria-label="`${entry.display_name || entry.name} versions`" class="space-y-0">
      <TimelineItem v-for="item in history" :key="item.version" class="group relative grid grid-cols-[1.25rem_minmax(0,1fr)] gap-x-2 pb-5 last:pb-0">
        <TimelineMarker class="relative z-10 mt-1.5 size-2.5 justify-self-center rounded-full bg-fg-subtle data-current:bg-primary" />
        <TimelineConnector class="absolute top-4 bottom-0 left-2.5 w-px -translate-x-1/2 bg-border group-data-last:hidden" />
        <div class="col-start-2 min-w-0 space-y-1.5">
          <div class="flex flex-wrap items-center gap-x-2 gap-y-0.5">
            <TimelineTitle class="font-mono text-label font-medium">{{ item.version }}</TimelineTitle>
            <Badge v-if="item.version === entry.default_version && entry.installed" variant="ok">Installed</Badge>
            <Badge v-else-if="item.version === entry.latest" variant="info">Latest</Badge>
            <TimelineTime v-if="item.released" :datetime="item.released" class="text-caption text-fg-subtle">{{ released(item.released) }}</TimelineTime>
          </div>
          <TimelineDescription v-if="item.changes?.length || !item.compatible" class="space-y-1.5">
            <p v-if="!item.compatible" class="text-label text-warn">Needs archie {{ item.min_archie }} or newer.</p>
            <ul v-if="item.changes?.length" class="space-y-1">
              <li v-for="(change, index) in item.changes" :key="index" class="grid grid-cols-[4.5rem_minmax(0,1fr)] gap-x-2 text-label">
                <span class="pt-px text-caption font-semibold uppercase" :class="KINDS[change.kind]?.tone">{{ KINDS[change.kind]?.label ?? change.kind }}</span>
                <span class="[overflow-wrap:anywhere]">{{ change.text }}</span>
              </li>
            </ul>
          </TimelineDescription>
        </div>
      </TimelineItem>
    </Timeline>
  </div>
</template>
