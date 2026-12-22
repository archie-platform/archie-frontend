<script setup lang="ts">
definePage({
  name: "org-approvals",
  meta: {
    section: "org_config",
    label: "Approvals",
    navPath: "/org",
    description: "Default owner, escalation path, approval deadline and autonomy proposals.",
  },
});

import { Plus, Trash2 } from "@lucide/vue";
import { computed, onMounted, ref } from "vue";
import { storeToRefs } from "pinia";

import PageHeader from "@/base/PageHeader.vue";
import { Button } from "@/components/ui/button";
import { DurationInput } from "@/components/ui/duration-input";
import { NumberField, NumberFieldContent, NumberFieldDecrement, NumberFieldIncrement, NumberFieldInput } from "@/components/ui/number-field";
import ActionError from "@/components/ui/action-error/ActionError.vue";
import { ReadError } from "@/components/ui/read-error";
import { Section } from "@/components/ui/section";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SettingRow } from "@/components/ui/setting-row";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import { ToggleGroup, ToggleGroupItem } from "@/components/ui/toggle-group";
import ChangedBy from "@/components/ChangedBy.vue";
import { errors } from "@/copy/errors";
import {
  ATTEMPTS_RANGE,
  AUTONOMY_RANGE,
  DAYS,
  RECURRENCE_RANGE,
  SANDBOX_AGENTS_RANGE,
  attemptsCount,
  autonomyCount,
  blackoutInput,
  blackoutIso,
  recurrenceCount,
  sandboxAgentsCount,
  toDraft,
  toPayload,
  type ApprovalsDraft,
} from "./approvals/lib/settings";
import { api, describeError, type OrgSettings } from "@/lib/api";
import { useOrgStore } from "@/stores/org";
import type { Member } from "@/org/org";

// The select has no empty option value, so "no default owner" is this marker.
const NONE = "none";
// Default deadline for a new step. The server accepts one minute to 30 days.
const NEW_STEP_DEADLINE = "4h";

const orgStore = useOrgStore();
const { org } = storeToRefs(orgStore);

const saved = ref<OrgSettings | null>(null);
const people = ref<Member[]>([]);
const draft = ref<ApprovalsDraft | null>(null);
const loadError = ref("");
const saveError = ref("");
const busy = ref(false);

// Only people with an org-wide membership can approve; the server rejects anyone else.
const eligible = computed(() => people.value.filter((member) => member.kind === "user" && !member.workspace_id));
const nameOf = (id: string) => eligible.value.find((member) => member.identity_id === id)?.display_name ?? id;

const dirty = computed(() => saved.value !== null && JSON.stringify(draft.value) !== JSON.stringify(toDraft(saved.value)));

async function load(): Promise<void> {
  loadError.value = "";
  try {
    await orgStore.loadOrg();
    if (!org.value) return;
    const [settings, members] = await Promise.all([api.orgSettings(), api.orgMembers<{ members: Member[] }>(org.value.id)]);
    people.value = members.members;
    saved.value = settings;
    draft.value = toDraft(settings);
  } catch (cause) {
    loadError.value = describeError(cause, errors.common.unknown);
  }
}

// A person can appear on the path only once, so each step offers its current
// selection plus the people not used by other steps.
function choices(account: string) {
  const taken = new Set(draft.value?.escalation.map((step) => step.account));
  return eligible.value.filter((member) => member.identity_id === account || !taken.has(member.identity_id));
}

const canAdd = computed(() => draft.value !== null && choices("").length > 0);

// The control clamps what it can, and this keeps the draft inside the range the
// server accepts whatever the control allows.
function setAutonomy(value: number | null | undefined): void {
  if (draft.value) draft.value.propose_autonomy_after = autonomyCount(value ?? AUTONOMY_RANGE.min);
}

function setRecurrence(value: number | null | undefined): void {
  if (draft.value) draft.value.recurrence_threshold = recurrenceCount(value ?? RECURRENCE_RANGE.min);
}

function setAttempts(value: number | null | undefined): void {
  if (draft.value) draft.value.attempts_per_run = attemptsCount(value ?? ATTEMPTS_RANGE.min);
}

function setSandboxAgents(value: number | null | undefined): void {
  if (draft.value) draft.value.sandbox_agents_per_run = sandboxAgentsCount(value ?? SANDBOX_AGENTS_RANGE.min);
}

function addBlackout(): void {
  draft.value?.timing.blackouts.push({ from: "", to: "", reason: "" });
}

function addStep(): void {
  const next = choices("")[0];
  if (draft.value && next) draft.value.escalation.push({ account: next.identity_id, deadline: NEW_STEP_DEADLINE });
}

async function save(): Promise<void> {
  if (!saved.value || !draft.value || busy.value) return;
  busy.value = true;
  saveError.value = "";
  try {
    const updated = await api.putOrgSettings(toPayload(saved.value, draft.value));
    saved.value = updated;
    draft.value = toDraft(updated);
  } catch (cause) {
    saveError.value = describeError(cause, errors.common.unknown);
  } finally {
    busy.value = false;
  }
}

onMounted(load);
</script>

<template>
  <div>
    <PageHeader title="Approvals" />
    <ReadError v-if="loadError" :message="loadError" retry-label="Retry" @retry="load" />
    <form v-else-if="draft" @submit.prevent="save">
      <Section>
        <SettingRow label="Default owner" for="approvals-owner">
          <Select
            :model-value="draft.default_owner || NONE"
            @update:model-value="draft.default_owner = $event === NONE ? '' : String($event)"
          >
            <SelectTrigger id="approvals-owner" class="w-64">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem :value="NONE">None</SelectItem>
              <SelectItem v-for="member in eligible" :key="member.identity_id" :value="member.identity_id">
                {{ member.display_name }}
              </SelectItem>
            </SelectContent>
          </Select>
        </SettingRow>
        <SettingRow label="Approval deadline" for="approvals-deadline">
          <DurationInput id="approvals-deadline" v-model="draft.approval_deadline" :units="['m', 'h']" />
        </SettingRow>
        <SettingRow label="Freeze actions" for="approvals-frozen" hint="Every action that changes something waits for approval.">
          <Switch id="approvals-frozen" v-model="draft.frozen" />
        </SettingRow>
        <SettingRow label="Incidents before a root-cause proposal" for="approvals-recurrence">
          <NumberField
            id="approvals-recurrence"
            :model-value="draft.recurrence_threshold"
            :min="RECURRENCE_RANGE.min"
            :max="RECURRENCE_RANGE.max"
            class="w-40"
            @update:model-value="setRecurrence"
          >
            <NumberFieldContent>
              <NumberFieldDecrement />
              <NumberFieldInput class="font-mono" />
              <NumberFieldIncrement />
            </NumberFieldContent>
          </NumberField>
        </SettingRow>
        <SettingRow label="Attempts per run" for="approvals-attempts">
          <NumberField
            id="approvals-attempts"
            :model-value="draft.attempts_per_run"
            :min="ATTEMPTS_RANGE.min"
            :max="ATTEMPTS_RANGE.max"
            class="w-40"
            @update:model-value="setAttempts"
          >
            <NumberFieldContent>
              <NumberFieldDecrement />
              <NumberFieldInput class="font-mono" />
              <NumberFieldIncrement />
            </NumberFieldContent>
          </NumberField>
        </SettingRow>
        <SettingRow label="Sandbox agents per run" for="approvals-sandbox-agents" hint="Sandboxed agents one run may start, across all its steps.">
          <NumberField
            id="approvals-sandbox-agents"
            :model-value="draft.sandbox_agents_per_run"
            :min="SANDBOX_AGENTS_RANGE.min"
            :max="SANDBOX_AGENTS_RANGE.max"
            class="w-40"
            @update:model-value="setSandboxAgents"
          >
            <NumberFieldContent>
              <NumberFieldDecrement />
              <NumberFieldInput class="font-mono" />
              <NumberFieldIncrement />
            </NumberFieldContent>
          </NumberField>
        </SettingRow>
        <SettingRow label="Approvals before an autonomy proposal" for="approvals-autonomy">
          <NumberField
            id="approvals-autonomy"
            :model-value="draft.propose_autonomy_after"
            :min="AUTONOMY_RANGE.min"
            :max="AUTONOMY_RANGE.max"
            class="w-40"
            @update:model-value="setAutonomy"
          >
            <NumberFieldContent>
              <NumberFieldDecrement />
              <NumberFieldInput class="font-mono" />
              <NumberFieldIncrement />
            </NumberFieldContent>
          </NumberField>
        </SettingRow>
      </Section>

      <Section title="Escalation path">
        <template #action>
          <Button type="button" variant="ghost" size="icon" aria-label="Add a step" :disabled="!canAdd" @click="addStep">
            <Plus />
          </Button>
        </template>
        <ol class="flex flex-col gap-2">
          <li v-for="(step, index) in draft.escalation" :key="index" class="flex flex-wrap items-center gap-3">
            <span class="w-6 text-label text-fg-muted">{{ index + 1 }}</span>
            <Select v-model="step.account">
              <SelectTrigger class="w-64" :aria-label="`Person for step ${index + 1}`">
                <SelectValue>{{ nameOf(step.account) }}</SelectValue>
              </SelectTrigger>
              <SelectContent>
                <SelectItem v-for="member in choices(step.account)" :key="member.identity_id" :value="member.identity_id">
                  {{ member.display_name }}
                </SelectItem>
              </SelectContent>
            </Select>
            <DurationInput v-model="step.deadline" :units="['m', 'h']" />
            <Button
              type="button"
              variant="ghost"
              size="icon"
              :aria-label="`Remove step ${index + 1}`"
              @click="draft.escalation.splice(index, 1)"
            >
              <Trash2 />
            </Button>
          </li>
        </ol>
      </Section>

      <Section title="Timing">
        <SettingRow label="Business days" hint="Empty means every day.">
          <ToggleGroup type="multiple" variant="outline" size="sm" aria-label="Business days" class="flex-wrap" v-model="draft.timing.days">
            <ToggleGroupItem v-for="day in DAYS" :key="day" :value="day" class="uppercase">{{ day }}</ToggleGroupItem>
          </ToggleGroup>
        </SettingRow>
        <SettingRow label="Business hours" hint="Outside these hours, actions that change something wait for approval. Empty covers the whole day.">
          <div class="flex flex-wrap items-center gap-2">
            <Input type="time" v-model="draft.timing.start" aria-label="Business hours start" class="w-32" />
            <span class="text-fg-muted">to</span>
            <Input type="time" v-model="draft.timing.end" aria-label="Business hours end" class="w-32" />
          </div>
        </SettingRow>
        <SettingRow label="Time zone" for="approvals-zone" hint="IANA zone such as Australia/Sydney. Empty is UTC.">
          <Input id="approvals-zone" v-model="draft.timing.zone" class="w-56 font-mono" placeholder="UTC" />
        </SettingRow>
        <SettingRow label="Blackouts" hint="Actions that change something wait for approval during a blackout.">
          <div class="flex flex-col gap-2">
            <ol v-if="draft.timing.blackouts.length" class="flex flex-col gap-2">
              <li v-for="(window, index) in draft.timing.blackouts" :key="index" class="flex flex-wrap items-center gap-2">
                <Input
                  type="datetime-local"
                  :model-value="blackoutInput(window.from)"
                  :aria-label="`Blackout ${index + 1} start`"
                  class="w-52"
                  @update:model-value="(value) => (window.from = blackoutIso(String(value)))"
                />
                <span class="text-fg-muted">to</span>
                <Input
                  type="datetime-local"
                  :model-value="blackoutInput(window.to)"
                  :aria-label="`Blackout ${index + 1} end`"
                  class="w-52"
                  @update:model-value="(value) => (window.to = blackoutIso(String(value)))"
                />
                <Input v-model="window.reason" :aria-label="`Blackout ${index + 1} reason`" placeholder="Reason" class="w-48" />
                <Button type="button" variant="ghost" size="icon" :aria-label="`Remove blackout ${index + 1}`" @click="draft.timing.blackouts.splice(index, 1)">
                  <Trash2 />
                </Button>
              </li>
            </ol>
            <Button type="button" variant="outline" size="sm" class="self-start" @click="addBlackout">
              <Plus data-icon="inline-start" /><span>Add blackout</span>
            </Button>
          </div>
        </SettingRow>
      </Section>

      <ActionError v-if="saveError" :message="saveError" class="mb-4" />
      <div class="flex flex-wrap items-center justify-between gap-2">
        <ChangedBy :at="saved?.updated_at" :by="saved?.updated_by" />
        <div class="ml-auto flex gap-2">
          <Button type="button" variant="ghost" :disabled="busy || !dirty" @click="draft = toDraft(saved!)">Discard</Button>
          <Button type="submit" :disabled="busy || !dirty">Save</Button>
        </div>
      </div>
    </form>
  </div>
</template>
