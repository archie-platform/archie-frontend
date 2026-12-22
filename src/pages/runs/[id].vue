<script setup lang="ts">
import ActionError from "@/components/ui/action-error/ActionError.vue";
definePage({
  name: "run",
  meta: {
    label: "Run",
    nav: false,
    navPath: "/runs",
    section: "runs",
  },
});

import { ChevronRight } from "@lucide/vue";
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute } from "vue-router";

import CodeView from "@/base/CodeView.vue";
import PageHeader from "@/base/PageHeader.vue";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CodeBlockCopyButton } from "@/components/ui/code-block";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { MetadataList } from "@/components/ui/metadata-list";
import { ReadError } from "@/components/ui/read-error";
import { Section } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { StatusDot } from "@/components/ui/status-dot";
import { Timestamp } from "@/components/ui/timestamp";
import { errors } from "@/copy/errors";
import { api, describeError, type Approval, type RunAction, type RunEntry, type RunStage } from "@/lib/api";
import { duration, emptyValue } from "@/lib/format";
import { scopeLabel } from "@/lib/scope";
import AgentTranscript from "@/workflows/AgentTranscript.vue";
import UserReference from "@/org/UserReference.vue";
import { usePoll, useRead } from "@/lib/use-read";
import { useLiveResource } from "@/stores/session";
import ApprovalsSection from "@/runs/ApprovalsSection.vue";
import { coveredSteps, coversSequence } from "@/runs/sequence";
import { ended, stateLabel, stateTone } from "@/runs/state";

/** A run's decision trail: where it came from, each action it asked to take
 * and how that was judged, and the steps it recorded. */
const route = useRoute("run");
const id = computed(() => String(route.params.id));
const { data, error, reload } = useRead(() => api.run(id.value));
onMounted(reload);
watch(id, () => void reload());
useLiveResource("work", () => void reload());
const finished = computed(() => !!data.value?.run.finished_at);
const cancellable = computed(() => (data.value ? !ended(data.value.run.state) : false));
usePoll(() => {
  if (data.value && !finished.value) void reload();
});

const origin = computed(() => {
  const o = data.value?.origin;
  if (!o) return [];
  return [
    ...(o.source ? [{ label: "Source", value: o.source }] : []),
    ...(o.declared_event_type ? [{ label: "Event type", value: o.declared_event_type }] : []),
    ...(o.trigger ? [{ label: "Trigger", value: o.trigger }] : []),
    ...(o.event_id ? [{ label: "Event", value: o.event_id, mono: true }] : []),
  ];
});

// A run that succeeded ends with the summary of its last finished step, so
// that step's target is the run's target.
const finalTarget = computed(() => {
  const trail = data.value;
  if (trail?.run.state !== "succeeded") return undefined;
  return trail.stages.filter((stage) => stage.state === "succeeded").at(-1)?.target;
});

const details = computed(() => {
  const run = data.value?.run;
  if (!run) return [];
  return [
    { label: "Workflow", value: run.workflow },
    ...origin.value,
    ...(run.attempts > 1 ? [{ label: "Attempts", value: String(run.attempts) }] : []),
    ...(run.error ? [{ label: "Error", value: run.error }] : []),
    ...(finalTarget.value ? [{ label: "Target", value: finalTarget.value.id }] : []),
    ...(run.detail ? [{ label: "Summary", value: run.detail }] : []),
    { label: "Run", value: run.id, mono: true },
  ];
});

// A step without an id is named by its type and position, which the type
// badge already shows.
const unnamed = (stage: RunStage, index: number) => stage.name === `${stage.type}@${index}`;

function stageDuration(stage: RunStage): string {
  if (!stage.started_at || !stage.ended_at) return "";
  return duration(new Date(stage.ended_at).getTime() - new Date(stage.started_at).getTime());
}

const transcripts = computed(() => {
  const byStage = new Map<string, RunEntry[]>();
  for (const entry of data.value?.entries ?? []) {
    if (!entry.step || entry.kind === "step") continue;
    byStage.set(entry.step, [...(byStage.get(entry.step) ?? []), entry]);
  }
  return byStage;
});
const openTranscripts = ref(new Set<string>());
function toggleTranscript(name: string): void {
  const open = new Set(openTranscripts.value);
  if (!open.delete(name)) open.add(name);
  openTranscripts.value = open;
}
const retrying = ref(false);
const retryError = ref("");
async function retry(): Promise<void> {
  retrying.value = true;
  retryError.value = "";
  try {
    await api.retryRun(id.value);
    await reload();
  } catch (cause) {
    retryError.value = describeError(cause, errors.common.unknown);
  } finally {
    retrying.value = false;
  }
}
const cancelling = ref(false);
const cancelError = ref("");
async function cancel(): Promise<void> {
  cancelling.value = true;
  cancelError.value = "";
  try {
    await api.cancelRun(id.value);
    await reload();
  } catch (cause) {
    cancelError.value = describeError(cause, errors.common.unknown);
  } finally {
    cancelling.value = false;
  }
}
function target(action: RunAction): string {
  const t = action.decision.action.target;
  return t?.ID ? `${t.Kind ? `${t.Kind} ` : ""}${t.ID}` : "";
}
const result = computed(() => {
  const value = data.value?.run.result;
  return emptyValue(value) ? "" : JSON.stringify(value, null, 2);
});

/** Whether the server's own result payload is open. The outcome above it is
 * what the operator reads; the payload is the server's shape, kept behind one
 * click. */
const rawResult = ref(false);

const humanise = (key: string) => key.replace(/_/g, " ").replace(/^./, (c) => c.toUpperCase());
const scalar = (value: unknown) => ["string", "number", "boolean"].includes(typeof value);

/** The run's result as metrics: its own scalar fields, and the token count a
 * model's usage adds up to. The answer is left out because the step that
 * produced it already shows it in prose. */
const outcome = computed(() => {
  const value = data.value?.run.result;
  if (!value || typeof value !== "object" || Array.isArray(value)) return [];
  const fields = value as Record<string, unknown>;
  const rows = Object.entries(fields)
    .filter(([key, item]) => key !== "answer" && scalar(item))
    .map(([key, item]) => ({ label: humanise(key), value: item === true ? "Yes" : item === false ? "No" : String(item) }));
  const usage = fields.usage;
  if (usage && typeof usage === "object" && "total_tokens" in usage) {
    const total = (usage as Record<string, unknown>).total_tokens;
    if (typeof total === "number") rows.push({ label: "Tokens", value: String(total) });
  }
  return rows;
});

/* An approval that covers several actions is shown once, in the order it
 * covers them, so the trail says which of them ran. Its actions are not
 * listed again on their own. */
const sequences = computed(() => {
  const trail = data.value?.actions ?? [];
  const requests = new Map<string, Approval>();
  for (const action of trail) {
    if (action.approval && coversSequence(action.approval)) requests.set(action.approval.id, action.approval);
  }
  const ended = !!data.value?.run.finished_at;
  return [...requests.values()].map((request) => ({ request, steps: coveredSteps(request, trail, ended) }));
});
const alone = computed(() => {
  const covered = new Set(sequences.value.flatMap((sequence) => sequence.steps.map((step) => step.decisionId)));
  return (data.value?.actions ?? []).filter((action) => !covered.has(action.decision.id));
});
</script>

<template>
  <div>
    <PageHeader :title="data ? data.run.workflow : 'Run'">
      <Badge v-if="data" :variant="stateTone(data.run.state)">{{ stateLabel(data.run.state) }}</Badge>
      <span v-if="data" class="text-caption text-fg-muted">Started <Timestamp :at="data.run.created_at" /></span>
      <Button v-if="data?.run.state === 'parked'" size="sm" :disabled="retrying" @click="retry">Retry</Button>
      <Button v-else-if="data && ended(data.run.state)" variant="outline" size="sm" :disabled="retrying" @click="retry">Re-run</Button>
      <Button v-if="cancellable" variant="destructive" size="sm" :disabled="cancelling" @click="cancel">Cancel</Button>
    </PageHeader>
    <ReadError v-if="error && !data" :message="error" retry-label="Retry" @retry="reload" />
    <div v-else-if="!data" role="status" aria-label="Loading run" class="space-y-2"><Skeleton class="h-24 w-full" /><Skeleton class="h-48 w-full" /></div>
    <template v-else>
      <ActionError v-if="error" :message="error" class="mb-2 text-caption text-danger" />
      <ActionError v-if="retryError" :message="retryError" class="mb-2 text-caption text-danger" />
      <ActionError v-if="cancelError" :message="cancelError" class="mb-2 text-caption text-danger" />
      <ApprovalsSection :run="id" @answered="reload" />
      <Section title="Details">
        <MetadataList :rows="details">
          <template #value="{ row }">
            <span v-if="row.label === 'Workflow'" class="inline-flex flex-wrap items-center gap-2">
              <RouterLink v-if="data.run.workflow_id" class="underline" :to="`/workflows/${data.run.workflow_id}`">{{ row.value }}</RouterLink>
              <span v-else>{{ row.value }}</span>
              <Badge variant="outline">v{{ data.run.workflow_version }}</Badge>
            </span>
            <span v-else-if="row.label === 'Event' || row.label === 'Run'" class="inline-flex items-center gap-1">
              <RouterLink v-if="row.label === 'Event'" class="underline" :to="{ path: '/events', query: { event: row.value } }">{{ row.value }}</RouterLink>
              <template v-else>{{ row.value }}</template>
              <CodeBlockCopyButton :value="row.value ?? ''" />
            </span>
            <span v-else-if="row.label === 'Target' && finalTarget">
              <span class="capitalize">{{ finalTarget.kind }}</span> · <span class="font-mono">{{ finalTarget.id }}</span>
            </span>
            <template v-else>{{ row.value }}</template>
          </template>
        </MetadataList>
      </Section>
      <Empty v-if="!data.actions?.length && !data.stages.length"><EmptyHeader><EmptyTitle>Nothing recorded yet</EmptyTitle></EmptyHeader></Empty>
      <Section v-if="data.actions?.length" title="Actions">
        <ul class="divide-y divide-border">
          <li v-for="sequence in sequences" :key="sequence.request.id" class="space-y-2 py-3">
            <div class="flex flex-wrap items-center gap-2">
              <Badge :variant="stateTone(sequence.request.state)">Approval {{ sequence.request.state }}</Badge>
              <Timestamp class="ml-auto text-caption text-fg-subtle" :at="sequence.request.requested_at" />
            </div>
            <p v-if="sequence.request.answered_by || sequence.request.answered_by_id" class="text-caption text-fg-muted">
              Answered by <UserReference :id="sequence.request.answered_by_id" :name="sequence.request.answered_by" /><template v-if="sequence.request.answered_via"> via {{ sequence.request.answered_via }}</template>
            </p>
            <ol class="space-y-1">
              <li v-for="step in sequence.steps" :key="step.decisionId" class="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span class="min-w-4 shrink-0 text-caption text-fg-muted">{{ step.position }}</span>
                <span class="font-mono text-label">{{ step.action }}</span>
                <span v-if="step.target" class="font-mono text-caption text-fg-muted">{{ step.target }}</span>
                <span v-if="step.installation" class="text-caption text-fg-muted">{{ scopeLabel(step.installation.scope) }} · <span class="font-mono">{{ step.installation.id }}</span></span>
                <Badge variant="outline">{{ stateLabel(step.level) }}</Badge>
                <Badge v-if="step.state" :variant="stateTone(step.state)">{{ step.state }}</Badge>
                <span v-if="step.detail" class="text-caption text-fg-muted">{{ step.detail }}</span>
              </li>
            </ol>
          </li>
          <li v-for="action in alone" :key="action.decision.id" class="space-y-1 py-3">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-mono text-label">{{ action.decision.action.connector }}.{{ action.decision.action.name }}</span>
              <span v-if="target(action)" class="text-caption text-fg-muted">{{ target(action) }}</span>
              <span v-if="action.decision.action.installation" class="text-caption text-fg-muted">{{ scopeLabel(action.decision.action.installation.scope) }} · <span class="font-mono">{{ action.decision.action.installation.id }}</span></span>
              <Badge variant="outline">{{ stateLabel(action.decision.level) }}</Badge>
              <Badge v-if="action.decision.dry" variant="secondary">Dry run</Badge>
              <Badge v-if="action.decision.refused_by" variant="danger">Refused by {{ action.decision.refused_by }}</Badge>
              <Badge v-if="action.approval" :variant="stateTone(action.approval.state)">Approval {{ action.approval.state }}</Badge>
              <Badge v-if="action.effect" :variant="stateTone(action.effect.state)">{{ action.effect.state }}</Badge>
              <Timestamp class="ml-auto text-caption text-fg-subtle" :at="action.decision.at" />
            </div>
            <p v-if="action.decision.reason" class="text-caption text-fg-muted">{{ action.decision.reason }}</p>
            <div v-if="action.decision.verdicts?.length || action.decision.change_request" class="mt-1 space-y-0.5 border-l-2 border-border pl-3 text-caption text-fg-muted">
              <p class="font-medium text-foreground">Why this decision?</p>
              <p v-if="action.decision.change_request">
                Change request required<template v-if="action.decision.change_request_rule"> ({{ action.decision.change_request_rule }})</template>
              </p>
              <ul v-if="action.decision.verdicts?.length" class="space-y-0.5">
                <li v-for="v in action.decision.verdicts" :key="v.guard">
                  <span class="font-mono">{{ v.guard }}</span>: {{ v.ceiling ? stateLabel(v.ceiling) : "no ceiling" }}<template v-if="v.advisory"> (advisory)</template><template v-if="v.findings?.length"> — {{ v.findings.map((f) => f.text).join("; ") }}</template><template v-if="v.failed">, failed: {{ v.failed }}</template>
                </li>
              </ul>
            </div>
            <p v-if="action.approval?.answered_by || action.approval?.answered_by_id" class="text-caption text-fg-muted">
              Answered by <UserReference :id="action.approval.answered_by_id" :name="action.approval.answered_by" /><template v-if="action.approval.answered_via"> via {{ action.approval.answered_via }}</template>
            </p>
            <p v-if="action.rejudged" class="text-caption text-fg-muted">Judged again before it ran: {{ action.rejudged.level }}<template v-if="action.rejudged.refused_by">, refused by {{ action.rejudged.refused_by }}</template></p>
            <p v-if="action.effect?.error" class="text-caption text-danger">{{ action.effect.error }}</p>
            <CodeView v-if="action.effect?.output" :code="action.effect.output" />
          </li>
        </ul>
      </Section>
      <Section v-if="data.stages.length" title="Steps">
        <ol class="divide-y divide-border">
          <li v-for="(stage, index) in data.stages" :key="stage.name" class="space-y-1 py-2">
            <div class="flex flex-wrap items-center gap-2">
              <StatusDot :tone="stateTone(stage.state)" :live="stage.state === 'running'" />
              <span class="text-caption text-fg-muted">{{ stateLabel(stage.state) }}</span>
              <span v-if="!unnamed(stage, index)" class="text-label font-medium">{{ stage.name }}</span>
              <Badge variant="outline" class="font-mono">{{ stage.type }}</Badge>
              <span v-if="stageDuration(stage)" class="text-caption text-fg-muted">{{ stageDuration(stage) }}</span>
              <Timestamp v-if="stage.started_at" class="ml-auto text-caption text-fg-subtle" :at="stage.started_at" />
            </div>
            <p v-if="stage.target" class="text-caption text-fg-muted">
              <span class="capitalize">{{ stage.target.kind }}</span> · <span class="font-mono">{{ stage.target.id }}</span>
            </p>
            <p v-if="stage.summary" class="text-label whitespace-pre-wrap">{{ stage.summary }}</p>
            <p v-if="stage.error" class="text-caption text-danger">{{ stage.error }}</p>
            <template v-if="transcripts.get(stage.name)">
              <Collapsible :open="openTranscripts.has(stage.name)" @update:open="toggleTranscript(stage.name)">
                <CollapsibleTrigger as-child>
                  <Button variant="ghost" size="sm" class="group -ml-2 px-2 text-caption font-normal text-fg-muted">
                    <ChevronRight class="transition-transform group-data-[state=open]/button:rotate-90" />
                    Transcript
                  </Button>
                </CollapsibleTrigger>
                <CollapsibleContent><AgentTranscript :entries="transcripts.get(stage.name) ?? []" /></CollapsibleContent>
              </Collapsible>
            </template>
          </li>
        </ol>
      </Section>
      <Section v-if="data.run.finished_at || result" title="Result">
        <template v-if="result">
          <MetadataList v-if="outcome.length" :rows="outcome" />
          <Collapsible v-model:open="rawResult">
            <CollapsibleTrigger as-child>
              <Button variant="ghost" size="sm" class="group -ml-2 px-2 text-caption font-normal text-fg-muted">
                <ChevronRight class="transition-transform group-data-[state=open]/button:rotate-90" />
                Raw result
              </Button>
            </CollapsibleTrigger>
            <CollapsibleContent><CodeView :code="result" lang="json" class="mt-2" /></CollapsibleContent>
          </Collapsible>
        </template>
        <Empty v-else><EmptyHeader><EmptyTitle>No output</EmptyTitle></EmptyHeader></Empty>
      </Section>
    </template>
  </div>
</template>
