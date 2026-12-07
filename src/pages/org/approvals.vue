<script setup lang="ts">
definePage({
  name: "org-approvals",
  meta: {
    section: "org_config",
    label: "Approvals",
    navPath: "/org",
    description: "Default owner, escalation path, approval deadline and the approvals that earn an autonomy proposal.",
  },
});

import { Plus, Trash2 } from "@lucide/vue";
import { computed, onMounted, ref } from "vue";
import { storeToRefs } from "pinia";

import PageHeader from "@/base/PageHeader.vue";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { DurationInput } from "@/components/ui/duration-input";
import { NumberField, NumberFieldContent, NumberFieldDecrement, NumberFieldIncrement, NumberFieldInput } from "@/components/ui/number-field";
import { ReadError } from "@/components/ui/read-error";
import { Section } from "@/components/ui/section";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { SettingRow } from "@/components/ui/setting-row";
import { errors } from "@/copy/errors";
import { AUTONOMY_RANGE, autonomyCount, toDraft, toPayload, type ApprovalsDraft } from "./approvals/lib/settings";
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
              <NumberFieldDecrement class="p-2" />
              <NumberFieldInput class="font-mono" />
              <NumberFieldIncrement class="p-2" />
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

      <Alert v-if="saveError" variant="destructive" class="mb-4"><AlertDescription>{{ saveError }}</AlertDescription></Alert>
      <div class="flex justify-end gap-2">
        <Button type="button" variant="ghost" :disabled="busy || !dirty" @click="draft = toDraft(saved!)">Discard</Button>
        <Button type="submit" :disabled="busy || !dirty">Save</Button>
      </div>
    </form>
  </div>
</template>
