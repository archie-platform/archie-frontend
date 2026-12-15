<script setup lang="ts">
import ActionError from "@/components/ui/action-error/ActionError.vue";
definePage({
  name: "alert",
  meta: {
    label: "Alert",
    nav: false,
    navPath: "/alerts",
    section: "alerts",
  },
});

import { computed, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute } from "vue-router";

import CodeView from "@/base/CodeView.vue";
import PageHeader from "@/base/PageHeader.vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CodeBlockCopyButton } from "@/components/ui/code-block";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { MetadataList } from "@/components/ui/metadata-list";
import { ReadError } from "@/components/ui/read-error";
import { Section } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { Timestamp } from "@/components/ui/timestamp";
import UserReference from "@/org/UserReference.vue";
import { errors } from "@/copy/errors";
import { api, describeError } from "@/lib/api";
import { emptyValue } from "@/lib/format";
import { useDetailName } from "@/lib/detail-name";
import { usePoll, useRead } from "@/lib/use-read";
import { useLiveResource } from "@/stores/session";
import {
  alertSeverityLabel,
  alertSeverityTone,
  alertStateLabel,
  alertStateTone,
  canAcknowledge,
  canReopen,
  canSuppress,
  suppressUntilInput,
  suppressUntilIso,
} from "@/alerts/alerts";

/** One alert: its lifecycle state, the run working it, the events that opened
 * and resolved it, and the transitions its state allows. */
const route = useRoute("alert");
const id = computed(() => String(route.params.id));
const { data, error, reload } = useRead(() => api.alert(id.value));
onMounted(reload);
watch(id, () => void reload());
useLiveResource("work", () => void reload());
usePoll(() => void reload());
useDetailName(() => data.value?.title);

const sources = useRead(() => api.eventSources());
onMounted(() => void sources.reload());
const sourceLabel = computed(() => {
  const source = data.value?.source_id;
  return sources.data.value?.find((s) => s.id === source)?.label ?? source ?? "";
});

const details = computed(() => {
  const a = data.value;
  if (!a) return [];
  return [
    { label: "State", value: alertStateLabel(a.state) },
    { label: "Severity", value: alertSeverityLabel(a.severity) },
    { label: "Source", value: sourceLabel.value },
    { label: "Target", value: `${a.target_kind} ${a.target_id}` },
    ...(a.run_id ? [{ label: "Run", value: a.run_id, run: true }] : []),
    { label: "Opened", value: a.opened_at, at: true },
    ...(a.acknowledged_at ? [{ label: "Acknowledged", value: a.acknowledged_at, at: true }] : []),
    ...(a.acknowledged_by_id ? [{ label: "Acknowledged by", value: a.acknowledged_by_id, userReference: true }] : []),
    ...(a.suppressed_until ? [{ label: "Suppressed until", value: a.suppressed_until, at: true }] : []),
    ...(a.resolved_at ? [{ label: "Resolved", value: a.resolved_at, at: true }] : []),
    { label: "Opened event", value: a.opened_event_id, event: true },
    ...(a.resolved_event_id ? [{ label: "Resolved event", value: a.resolved_event_id, event: true }] : []),
    { label: "Key", value: a.key, mono: true },
    { label: "Alert", value: a.id, mono: true },
  ];
});

const labels = computed(() => (emptyValue(data.value?.labels) ? "" : JSON.stringify(data.value?.labels, null, 2)));

const busy = ref(false);
const actionError = ref("");
async function act(work: () => Promise<unknown>): Promise<void> {
  busy.value = true;
  actionError.value = "";
  try {
    await work();
  } catch (cause) {
    actionError.value = describeError(cause, errors.common.unknown);
  } finally {
    busy.value = false;
    await reload();
  }
}

const acknowledge = (): Promise<void> => act(() => api.acknowledgeAlert(id.value));
const reopen = (): Promise<void> => act(() => api.reopenAlert(id.value));

const suppressing = ref(false);
const suppressUntil = ref("");
function openSuppress(): void {
  suppressUntil.value = suppressUntilInput();
  actionError.value = "";
  suppressing.value = true;
}
async function suppress(): Promise<void> {
  const until = suppressUntilIso(suppressUntil.value);
  if (!until) return;
  await act(() => api.suppressAlert(id.value, until));
  if (!actionError.value) suppressing.value = false;
}
</script>

<template>
  <div>
    <PageHeader :title="data ? data.title : 'Alert'">
      <template v-if="data">
        <Badge :variant="alertStateTone(data.state)">{{ alertStateLabel(data.state) }}</Badge>
        <Badge :variant="alertSeverityTone(data.severity)">{{ alertSeverityLabel(data.severity) }}</Badge>
        <Button v-if="canReopen(data.state)" variant="outline" size="sm" :disabled="busy" @click="reopen">Reopen</Button>
        <Button v-if="canSuppress(data.state)" variant="outline" size="sm" :disabled="busy" @click="openSuppress">Suppress</Button>
        <Button v-if="canAcknowledge(data.state)" size="sm" :disabled="busy" @click="acknowledge">Acknowledge</Button>
      </template>
    </PageHeader>
    <ReadError v-if="error && !data" :message="error" retry-label="Retry" @retry="reload" />
    <div v-else-if="!data" role="status" aria-label="Loading alert" class="space-y-2"><Skeleton class="h-24 w-full" /><Skeleton class="h-48 w-full" /></div>
    <template v-else>
      <ActionError v-if="error" :message="error" class="mb-2 text-caption text-danger" />
      <ActionError v-if="actionError && !suppressing" :message="actionError" class="mb-2 text-caption text-danger" />
      <Section v-if="data.summary" title="Summary">
        <p class="text-label whitespace-pre-wrap">{{ data.summary }}</p>
      </Section>
      <Section title="Alert">
        <MetadataList :rows="details">
          <template #value="{ row }">
            <Timestamp v-if="'at' in row && row.at" :at="row.value" />
            <UserReference v-else-if="'userReference' in row" :id="row.value" />
            <RouterLink v-else-if="'run' in row" class="underline" :to="`/runs/${row.value}`">Run</RouterLink>
            <RouterLink v-else-if="'event' in row" class="underline" :to="`/events?event=${row.value}`">{{ row.value.slice(0, 8) }}</RouterLink>
            <span v-else-if="row.label === 'Alert'" class="inline-flex items-center gap-1 font-mono"><span>{{ row.value }}</span><CodeBlockCopyButton :value="row.value" /></span>
            <span v-else :class="'mono' in row && row.mono ? 'font-mono' : undefined">{{ row.value }}</span>
          </template>
        </MetadataList>
      </Section>
      <Section v-if="labels" title="Labels">
        <CodeView :code="labels" lang="json" />
      </Section>
    </template>

    <Dialog v-model:open="suppressing">
      <DialogContent class="sm:max-w-md">
        <DialogHeader><DialogTitle>Suppress {{ data?.title }}</DialogTitle></DialogHeader>
        <form id="suppress-alert" @submit.prevent="suppress">
          <label for="suppress-until" class="mb-1 block text-label">Until</label>
          <Input id="suppress-until" v-model="suppressUntil" type="datetime-local" required />
          <ActionError v-if="actionError" :message="actionError" class="mt-2 text-caption text-danger" />
        </form>
        <DialogFooter>
          <Button type="button" variant="ghost" @click="suppressing = false">Cancel</Button>
          <Button type="submit" form="suppress-alert" :disabled="busy">Suppress</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
