<script setup lang="ts">
import ActionError from "@/components/ui/action-error/ActionError.vue";
import { computed, onMounted, ref, watch } from "vue";
import { RouterLink, useRoute } from "vue-router";

import PageHeader from "@/base/PageHeader.vue";
import { Button } from "@/components/ui/button";
import { MetadataList } from "@/components/ui/metadata-list";
import { ReadError } from "@/components/ui/read-error";
import { Section } from "@/components/ui/section";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import ActionTypeDetail from "@/controls/ActionTypeDetail.vue";
import { errors } from "@/copy/errors";
import { api, describeError } from "@/lib/api";
import { useDetailName } from "@/lib/detail-name";
import { useRead } from "@/lib/use-read";
import { stateLabel } from "@/runs/state";

definePage({
  name: "controls-action-type",
  meta: {
    label: "Action type",
    nav: false,
    navPath: "/controls/action-types",
    section: "controls",
  },
});

const route = useRoute("controls-action-type");
const id = computed(() => String(route.params.id));

const { data, error, reload } = useRead(() => api.actionType(id.value));
onMounted(() => void reload());
watch(id, () => void reload());
useDetailName(() => (data.value ? `${data.value.connector}.${data.value.action}` : undefined));

const details = computed(() => {
  const c = data.value;
  if (!c) return [];
  return [
    { label: "Action", value: `${c.connector}.${c.action}`, mono: true },
    ...(c.target_kind ? [{ label: "Target", value: c.environment ? `${c.target_kind} · ${c.environment}` : c.target_kind }] : []),
    { label: "Level", value: stateLabel(c.level) },
    { label: "Default", value: stateLabel(c.default) },
    { label: "Approved in a row", value: c.threshold ? `${c.count} / ${c.threshold}` : String(c.count) },
    { label: "Decisions", value: String(c.decisions) },
  ];
});

const LEVELS = ["act_quietly", "act_and_tell", "propose_and_wait", "escalate", "never"] as const;
const resetError = ref("");
const resetting = ref(false);
async function setLevel(level: unknown): Promise<void> {
  if (!data.value || typeof level !== "string" || level === data.value.level) return;
  resetError.value = "";
  resetting.value = true;
  try {
    await api.setActionTypeLevel(data.value.id, level);
  } catch (cause) {
    resetError.value = describeError(cause, errors.common.unknown);
  } finally {
    resetting.value = false;
  }
  await reload();
}
async function reset(): Promise<void> {
  if (!data.value) return;
  resetError.value = "";
  resetting.value = true;
  try {
    await api.resetActionType(data.value.id);
  } catch (cause) {
    resetError.value = describeError(cause, errors.common.unknown);
  } finally {
    resetting.value = false;
  }
  await reload();
}
</script>

<template>
  <div>
    <PageHeader :title="data ? `${data.connector}.${data.action}` : id">
      <template #actions>
        <Button as-child variant="outline" size="sm"><RouterLink to="/controls/action-types">All action types</RouterLink></Button>
        <Button
          v-if="data"
          variant="outline"
          size="sm"
          :disabled="resetting || data.level === data.default"
          @click="reset"
        >Reset to {{ stateLabel(data.default) }}</Button>
      </template>
    </PageHeader>

    <ActionError v-if="resetError" :message="resetError" class="mb-3 text-caption text-danger" />
    <ReadError v-if="error" :message="error" retry-label="Retry" @retry="reload" />
    <Skeleton v-else-if="!data" class="h-32 w-full" />
    <div v-else class="space-y-4">
      <div class="flex flex-wrap items-center gap-2">
        <Select :model-value="data.level" :disabled="resetting" @update:model-value="setLevel">
          <SelectTrigger size="sm" aria-label="Autonomy level" class="w-44"><SelectValue /></SelectTrigger>
          <SelectContent>
            <SelectItem v-for="lvl in LEVELS" :key="lvl" :value="lvl">{{ stateLabel(lvl) }}</SelectItem>
          </SelectContent>
        </Select>
        <span v-if="data.level !== data.default" class="text-caption text-fg-muted">from {{ stateLabel(data.default) }}</span>
      </div>

      <Section title="Details">
        <MetadataList :rows="details" />
      </Section>

      <Section title="History">
        <ActionTypeDetail :id="id" />
      </Section>
    </div>
  </div>
</template>
