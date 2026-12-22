<script setup lang="ts">
import ActionError from "@/components/ui/action-error/ActionError.vue";
definePage({
  name: "proposal",
  meta: {
    label: "Proposal",
    nav: false,
    navPath: "/proposals",
    section: "proposals",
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
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { MetadataList } from "@/components/ui/metadata-list";
import { ReadError } from "@/components/ui/read-error";
import { Section } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Timestamp } from "@/components/ui/timestamp";
import { errors } from "@/copy/errors";
import { api, describeError } from "@/lib/api";
import { emptyValue } from "@/lib/format";
import { useDetailName } from "@/lib/detail-name";
import { usePoll, useRead } from "@/lib/use-read";
import { useLiveResource } from "@/stores/session";
import { stateLabel, stateTone } from "@/runs/state";
import UserReference from "@/org/UserReference.vue";
import { actionTone, approveProposal, kindLabel, proposalStateLabel, proposalTone } from "@/proposals/state";

/** A proposal with its evidence, the actions it will take and how each was
 * judged, and the answer that approves or rejects it. */
const route = useRoute("proposal");
const id = computed(() => String(route.params.id));
const { data, error, reload } = useRead(() => api.proposal(id.value));
onMounted(reload);
watch(id, () => void reload());
useLiveResource(null, () => void reload());
usePoll(() => {
  if (data.value && (data.value.state === "pending" || data.value.state === "approved")) void reload();
});

const pending = computed(() => data.value?.state === "pending");
const details = computed(() => {
  const p = data.value;
  if (!p) return [];
  return [
    { label: "Kind", value: kindLabel(p.kind) },
    { label: "Approval", value: p.required_role ? `${p.needs === "authority" ? "Policy authority" : "Owner"} (${p.required_role})` : p.needs === "authority" ? "Policy authority" : "Owner" },
    ...(p.target_id ? [{ label: "Target", value: `${p.target_kind} ${p.target_id}` }] : []),
    { label: "Proposed by", value: p.proposed_by_id, userReference: true },
    ...(p.answered_by_id ? [{ label: p.state === "rejected" ? "Rejected by" : "Approved by", value: p.answered_by_id, userReference: true }] : []),
    ...(p.answer_reason ? [{ label: "Reason", value: p.answer_reason }] : []),
    { label: "Proposal", value: p.id, mono: true },
  ];
});
useDetailName(() => data.value?.title);

// What a proposal carries is the server's shape, and the operator is being
// asked to approve it, so each kind is read out rather than dumped: the
// workflow it would publish, the policy it would add, and how it was built.
// A shape this page does not know says so and keeps its payload behind one
// click, instead of putting escaped JSON on the primary surface.
const shown = (value: unknown) => (emptyValue(value) ? "" : JSON.stringify(value, null, 2));

// The wire's policy kinds, in the words the Controls pages use for them.
const POLICY_KINDS: Record<string, string> = {
  hard_rules: "Hard rules",
  change_request: "Change-request rules",
  basic: "Basic policy",
};

interface ProposedChange {
  name?: string;
  purpose?: string;
  workflow?: string;
  policy?: string;
  policy_kind?: string;
}
const change = computed<ProposedChange | undefined>(() => {
  const value = data.value?.change;
  return value && typeof value === "object" && !Array.isArray(value) ? (value as ProposedChange) : undefined;
});
const changeFields = computed(() => {
  const c = change.value;
  if (!c) return [];
  return [
    ...(c.name ? [{ label: "Workflow", value: c.name }] : []),
    ...(c.purpose ? [{ label: "Purpose", value: c.purpose }] : []),
    ...(c.policy_kind ? [{ label: "Policy", value: POLICY_KINDS[c.policy_kind] ?? c.policy_kind }] : []),
  ];
});
const changeCode = computed(() => change.value?.workflow ?? change.value?.policy ?? "");
const changeIsScript = computed(() => !!change.value?.workflow);
const changeIsCedar = computed(() => !!change.value?.policy && change.value?.policy_kind !== "basic");
const changeUnknown = computed(() => !!data.value?.change && !changeCode.value);

const connected = (value: unknown): string[] =>
  Array.isArray(value) ? value.map((item) => String(item)) : [];
const listWords = (items: string[]): string =>
  items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

interface ProposalEvidence {
  starter?: string;
  adapted?: boolean;
  connected?: unknown[];
}
const evidence = computed<ProposalEvidence | undefined>(() => {
  const value = data.value?.evidence;
  return value && typeof value === "object" && !Array.isArray(value) ? (value as ProposalEvidence) : undefined;
});
const evidenceLine = computed(() => {
  const e = evidence.value;
  if (!e) return "";
  const parts = [
    e.starter ? `Built from the ${e.starter} starter${e.adapted ? ", adapted for this organisation" : ""}.` : "",
    connected(e.connected).length ? `Uses ${listWords(connected(e.connected))}.` : "",
  ];
  return parts.filter(Boolean).join(" ");
});
const evidenceUnknown = computed(() => !!data.value?.evidence && !evidenceLine.value);
const rawEvidence = ref(false);
const rawChange = ref(false);
const rawChangeCode = computed(() => shown(data.value?.change));
const rawEvidenceCode = computed(() => shown(data.value?.evidence));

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
const approve = () => act(() => approveProposal(id.value));
const dryRun = () => act(() => api.dryRunProposal(id.value));

const rejecting = ref(false);
const reason = ref("");
async function reject(): Promise<void> {
  await act(() => api.rejectProposal(id.value, reason.value.trim()));
  if (!actionError.value) rejecting.value = false;
}
</script>

<template>
  <div>
    <PageHeader :title="data ? data.title : 'Proposal'">
      <Badge v-if="data" :variant="proposalTone(data.state)">{{ proposalStateLabel(data.state) }}</Badge>
      <span v-if="data" class="text-caption text-fg-muted">Proposed <Timestamp :at="data.created_at" /></span>
      <Button
        v-if="pending"
        variant="outline"
        size="sm"
        :disabled="busy || data?.can_approve === false"
        :title="data?.can_approve === false ? 'You do not have permission to answer this proposal' : undefined"
        @click="rejecting = true"
      >Reject</Button>
      <Button
        v-if="pending"
        size="sm"
        :disabled="busy || data?.can_approve === false"
        :title="data?.can_approve === false ? 'You do not have permission to answer this proposal' : undefined"
        @click="approve"
      >Approve</Button>
    </PageHeader>
    <ReadError v-if="error && !data" :message="error" retry-label="Retry" @retry="reload" />
    <div v-else-if="!data" role="status" aria-label="Loading proposal" class="space-y-2"><Skeleton class="h-24 w-full" /><Skeleton class="h-48 w-full" /></div>
    <template v-else>
      <ActionError v-if="error" :message="error" class="mb-2 text-caption text-danger" />
      <ActionError v-if="actionError" :message="actionError" class="mb-2 text-caption text-danger" />
      <Section title="Summary">
        <p class="mb-3 text-label whitespace-pre-wrap">{{ data.summary }}</p>
        <MetadataList :rows="details">
          <template #value="{ row }">
            <span v-if="row.label === 'Proposal'" class="inline-flex items-center gap-1">{{ row.value }}<CodeBlockCopyButton :value="row.value ?? ''" /></span>
            <UserReference v-else-if="'userReference' in row" :id="row.value" />
            <template v-else>{{ row.value }}</template>
          </template>
        </MetadataList>
      </Section>
      <Section v-if="evidenceLine || evidenceUnknown" title="Evidence">
        <p v-if="evidenceLine" class="text-label">{{ evidenceLine }}</p>
        <template v-else>
          <p class="mb-2 text-caption text-fg-muted">Unrecognised evidence.</p>
          <Button variant="link" size="xs" class="px-0 text-caption text-fg-muted" @click="rawEvidence = !rawEvidence">{{ rawEvidence ? "Hide" : "Show" }} evidence</Button>
          <CodeView v-if="rawEvidence" class="mt-2" :code="rawEvidenceCode" />
        </template>
      </Section>
      <Section v-if="data.trigger" title="Trigger">
        <MetadataList
          :rows="[
            { label: 'Name', value: data.trigger.name },
            { label: 'Source', value: data.trigger.source_id },
            { label: 'Event type', value: data.trigger.declared_event_type },
            ...Object.entries(data.trigger.filter ?? {}).map(([k, v]) => ({ label: k, value: v })),
          ]"
        />
        <CodeView class="mt-3" :code="data.trigger.workflow" lang="typescript" />
        <CodeView v-if="data.trigger.policy" class="mt-3" :code="data.trigger.policy" lang="cedar" />
      </Section>
      <Section v-if="data.trigger" title="Dry run">
        <template v-if="pending" #action><Button variant="outline" size="sm" :disabled="busy" @click="dryRun">Test on an event</Button></template>
        <template v-if="data.trigger.dry_run">
          <div class="flex flex-wrap items-center gap-2">
            <Badge :variant="stateTone(data.trigger.dry_run.state)">{{ stateLabel(data.trigger.dry_run.state) }}</Badge>
            <RouterLink class="text-caption underline" :to="`/runs/${data.trigger.dry_run.run_id}`">Run</RouterLink>
          </div>
          <p v-if="data.trigger.dry_run.error" class="mt-2 text-caption text-danger">{{ data.trigger.dry_run.error }}</p>
          <p v-if="data.trigger.dry_run.findings" class="mt-2 text-label whitespace-pre-wrap">{{ data.trigger.dry_run.findings }}</p>
          <ul v-if="data.trigger.dry_run.actions.length" class="mt-2 divide-y divide-border">
            <li v-for="a in data.trigger.dry_run.actions" :key="a.action + a.target" class="py-2 text-caption">
              <span class="font-mono text-label">{{ a.action }}</span> on {{ a.target }}: {{ a.outcome }}<template v-if="a.why"> ({{ a.why }})</template>
            </li>
          </ul>
        </template>
        <Empty v-else><EmptyHeader><EmptyTitle>Not tested</EmptyTitle></EmptyHeader></Empty>
      </Section>
      <Section v-if="change" title="Change">
        <MetadataList v-if="changeFields.length" :rows="changeFields" class="mb-3" />
        <div v-if="data.current_policy !== undefined && changeCode" class="grid gap-3 lg:grid-cols-2">
          <div>
            <p class="mb-1 text-caption font-medium text-fg-muted">Current policy</p>
            <CodeView :code="data.current_policy || 'No policy published yet.'" :lang="changeIsCedar ? 'cedar' : 'text'" />
          </div>
          <div>
            <p class="mb-1 text-caption font-medium text-fg-muted">Proposed addition</p>
            <CodeView :code="changeCode" :lang="changeIsScript ? 'typescript' : changeIsCedar ? 'cedar' : 'text'" />
          </div>
        </div>
        <CodeView v-else-if="changeCode" :code="changeCode" :lang="changeIsScript ? 'typescript' : changeIsCedar ? 'cedar' : 'text'" />
        <template v-if="changeUnknown">
          <p class="mb-2 text-caption text-fg-muted">Unrecognised change kind.</p>
          <Button variant="link" size="xs" class="px-0 text-caption text-fg-muted" @click="rawChange = !rawChange">{{ rawChange ? "Hide" : "Show" }} change</Button>
          <CodeView v-if="rawChange" class="mt-2" :code="rawChangeCode" />
        </template>
      </Section>
      <Section v-if="data.actions.length" title="Actions">
        <ol class="divide-y divide-border">
          <li v-for="action in data.actions" :key="action.seq" class="space-y-1 py-3">
            <div class="flex flex-wrap items-center gap-2">
              <span class="font-mono text-label">{{ action.connector }}.{{ action.action }}</span>
              <span v-if="action.target_id" class="text-caption text-fg-muted">{{ action.target_kind }} {{ action.target_id }}</span>
              <Badge v-if="action.level" variant="outline">{{ stateLabel(action.level) }}</Badge>
              <Badge v-if="action.refused_by" variant="danger">Refused by {{ action.refused_by }}</Badge>
              <Badge v-if="data.state !== 'pending' && data.state !== 'rejected'" :variant="actionTone(action.state)">{{ action.state }}</Badge>
            </div>
            <p v-if="action.reason" class="text-caption text-fg-muted">{{ action.reason }}</p>
            <ul v-if="action.verdicts?.length" class="text-caption text-fg-muted">
              <li v-for="v in action.verdicts" :key="v.guard">
                <span class="font-mono">{{ v.guard }}</span>: {{ stateLabel(v.ceiling) }}<template v-if="v.findings?.length"> ({{ v.findings.map((f) => f.text).join("; ") }})</template><template v-if="v.failed">, failed: {{ v.failed }}</template>
              </li>
            </ul>
            <CodeView :code="JSON.stringify(action.input, null, 2)" />
            <p v-if="action.outcome" class="text-caption" :class="action.state === 'ran' ? 'text-fg-muted' : 'text-danger'">{{ action.outcome }}</p>
          </li>
        </ol>
      </Section>
      <p v-if="data.run_id" class="text-caption"><RouterLink class="underline" :to="`/runs/${data.run_id}`">View run</RouterLink></p>
    </template>

    <Dialog v-model:open="rejecting">
      <DialogContent>
        <DialogHeader><DialogTitle>Reject this proposal</DialogTitle></DialogHeader>
        <Textarea v-model="reason" rows="3" aria-label="Reason" placeholder="Why" />
        <ActionError v-if="actionError" :message="actionError" class="text-caption text-danger" />
        <DialogFooter>
          <Button variant="ghost" :disabled="busy" @click="rejecting = false">Cancel</Button>
          <Button variant="destructive" :disabled="busy || !reason.trim()" @click="reject">Reject</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  </div>
</template>
