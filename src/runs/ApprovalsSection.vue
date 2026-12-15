<script setup lang="ts">
import ActionError from "@/components/ui/action-error/ActionError.vue";
import { computed, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ReadError } from "@/components/ui/read-error";
import { Section } from "@/components/ui/section";
import { Timestamp } from "@/components/ui/timestamp";
import { useAccountsStore } from "@/accounts/accounts";
import { errors } from "@/copy/errors";
import { api, describeError, type Approval } from "@/lib/api";
import { useRead } from "@/lib/use-read";
import { answerApproval } from "@/runs/answer";
import { coversSequence } from "@/runs/sequence";
import { stateLabel } from "./state";
import { useLiveResource } from "@/stores/session";

/** Waiting approvals are a filter on runs: each asks a person to allow the
 * actions a run wants to take, in order. With `run`, only that run's. */
const props = defineProps<{ run?: string }>();
const emit = defineEmits<{ answered: [] }>();

const accounts = useAccountsStore();
const { data, error, reload } = useRead(() => api.approvals());
onMounted(() => {
  reload();
  if (!accounts.status) void accounts.load();
});
useLiveResource("work", () => void reload());

function isSelfApprovalBlocked(approval: Approval): boolean {
  const userId = accounts.status?.user?.id;
  return Boolean(approval.require_sod && userId && approval.initiator_id === userId);
}

const waiting = computed(() =>
  (data.value ?? []).filter((a) => a.state === "pending" && (!props.run || a.run_id === props.run)),
);
const busy = ref("");
const answerError = ref("");
async function answer(id: string, approved: boolean): Promise<void> {
  busy.value = id;
  answerError.value = "";
  try {
    await answerApproval(id, approved);
    emit("answered");
  } catch (cause) {
    answerError.value = describeError(cause, errors.common.unknown);
  } finally {
    busy.value = "";
    await reload();
  }
}
</script>

<template>
  <ReadError v-if="error" :message="error" retry-label="Retry" class="mb-4" @retry="reload" />
  <Section v-else-if="waiting.length" title="Waiting for approval">
    <ActionError v-if="answerError" :message="answerError" class="mb-2 text-caption text-danger" />
    <ul class="divide-y divide-border">
      <li v-for="approval in waiting" :key="approval.id" class="flex flex-wrap items-center gap-x-3 gap-y-1 py-2">
        <div class="min-w-0 flex-1">
          <ol v-if="coversSequence(approval)" class="space-y-1">
            <li v-for="(step, index) in approval.steps" :key="step.decision_id" class="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span class="min-w-4 shrink-0 text-caption text-fg-muted">{{ index + 1 }}</span>
              <span class="font-mono text-label">{{ step.action }}</span>
              <span v-if="step.target" class="font-mono text-caption text-fg-muted">{{ step.target }}</span>
            </li>
          </ol>
          <p v-else class="text-label">{{ approval.summary || approval.action }}</p>
          <p class="text-caption text-fg-muted">
            <template v-if="!coversSequence(approval)">
              <span class="font-mono">{{ approval.action }}</span>
              <template v-if="approval.target"> on <span class="font-mono">{{ approval.target }}</span></template>
            </template>
            <template v-if="!run"><span v-if="!coversSequence(approval)"> · </span><RouterLink class="underline" :to="`/runs/${approval.run_id}`">run</RouterLink></template>
            <template v-if="approval.deadline"><span v-if="!coversSequence(approval) || !run"> · </span>due <Timestamp :at="approval.deadline" /></template>
          </p>
        </div>
        <Badge v-if="approval.require_sod" variant="secondary">Four-eyes</Badge>
        <Badge variant="outline">{{ stateLabel(approval.level) }}</Badge>
        <Button size="sm" variant="outline" :disabled="busy === approval.id" @click="answer(approval.id, false)">Deny</Button>
        <Button
          size="sm"
          :disabled="busy === approval.id || isSelfApprovalBlocked(approval)"
          :title="isSelfApprovalBlocked(approval) ? 'Initiator cannot self-approve when four-eyes approval is required' : undefined"
          @click="answer(approval.id, true)"
        >
          Approve
        </Button>
      </li>
    </ul>
  </Section>
</template>
