<script setup lang="ts">
import { computed, onMounted, ref, watch } from "vue";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CodeTextarea } from "@/components/ui/code-textarea";
import { ReadError } from "@/components/ui/read-error";
import { Section } from "@/components/ui/section";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Timestamp } from "@/components/ui/timestamp";
import { errors } from "@/copy/errors";
import { api, describeError, type PolicyKind } from "@/lib/api";
import { useRead } from "@/lib/use-read";
import UserReference from "@/org/UserReference.vue";

/** One policy set: the current text, edited in place and published as a new
 * version, and the versions before it, read-only. The hard rules and
 * change-request rules are Cedar; the basic policy is the plain language the
 * policy guard judges every action against, one rule per line. */
const props = defineProps<{ kind: PolicyKind; title: string }>();
const prose = computed(() => props.kind === "basic");

const latest = useRead(() => api.policyText(props.kind));
onMounted(latest.reload);
const picked = ref(0);
const old = useRead(() => api.policyText(props.kind, picked.value));
watch(picked, (v) => v && void old.reload());

const text = ref("");
const base = ref(0);
watch(() => latest.data.value, (p) => {
  if (p && !base.value) {
    text.value = p.body;
    base.value = p.version;
  }
});
const viewingOld = computed(() => !!picked.value && picked.value !== latest.data.value?.version);
const edited = computed(() => !!latest.data.value && text.value !== latest.data.value.body);

const busy = ref(false);
const publishError = ref("");
async function publish(): Promise<void> {
  busy.value = true;
  publishError.value = "";
  try {
    const current = await api.policyText(props.kind);
    if (current.version !== base.value) {
      publishError.value = `Version ${current.version} was published after you opened version ${base.value}. Copy your changes, then discard them to load it.`;
      return;
    }
    const saved = await api.putPolicyText(props.kind, text.value);
    base.value = saved.version;
    text.value = saved.body;
    await latest.reload();
  } catch (cause) {
    publishError.value = describeError(cause, errors.common.unknown);
  } finally {
    busy.value = false;
  }
}
function discard(): void {
  base.value = 0;
  publishError.value = "";
  void latest.reload();
}
</script>

<template>
  <Section :title="title" :edited="edited">
    <template v-if="latest.data.value?.version" #action>
      <Select v-if="(latest.data.value.versions?.length ?? 0) > 1" :model-value="String(picked || latest.data.value.version)" @update:model-value="(v) => (picked = Number(v) === latest.data.value?.version ? 0 : Number(v))">
        <SelectTrigger size="sm" :aria-label="`${title} version`"><SelectValue /></SelectTrigger>
        <SelectContent>
          <SelectItem v-for="v in latest.data.value.versions" :key="v.version" :value="String(v.version)">Version {{ v.version }}</SelectItem>
        </SelectContent>
      </Select>
      <Badge v-else variant="outline">Version {{ latest.data.value.version }}</Badge>
    </template>
    <ReadError v-if="latest.error.value" :message="latest.error.value" retry-label="Retry" @retry="latest.reload" />
    <Skeleton v-else-if="!latest.data.value" class="h-40 w-full" />
    <template v-else-if="viewingOld">
      <ReadError v-if="old.error.value" :message="old.error.value" retry-label="Retry" @retry="old.reload" />
      <p v-if="old.data.value" class="mb-2 text-caption text-fg-muted">
        <Timestamp :at="old.data.value.created_at" /><template v-if="old.data.value.created_by"> by <UserReference :id="old.data.value.created_by" /></template>
      </p>
      <CodeTextarea v-if="!prose" :model-value="old.data.value?.body ?? ''" readonly class="min-h-60" :aria-label="`${title}, version ${picked}`" />
      <Textarea v-else :model-value="old.data.value?.body ?? ''" readonly class="min-h-60" :aria-label="`${title}, version ${picked}`" />
    </template>
    <template v-else>
      <p v-if="latest.data.value.version" class="mb-2 text-caption text-fg-muted">
        <Timestamp :at="latest.data.value.created_at" /><template v-if="latest.data.value.created_by"> by <UserReference :id="latest.data.value.created_by" /></template>
      </p>
      <p v-if="prose" class="mb-2 text-caption text-fg-muted">One rule per line. The policy guard judges every action against these.</p>
      <CodeTextarea v-if="!prose" v-model="text" class="min-h-60" :aria-label="title" />
      <Textarea v-else v-model="text" class="min-h-60" spellcheck :aria-label="title" />
      <div class="mt-2 flex flex-wrap items-center justify-end gap-2">
        <p v-if="publishError" role="alert" class="mr-auto text-caption text-danger">{{ publishError }}</p>
        <Button size="sm" variant="outline" :disabled="!edited || busy" :aria-label="`Discard ${title}`" @click="discard">Discard</Button>
        <Button size="sm" :disabled="!edited || busy" :aria-label="`Publish ${title}`" @click="publish">Publish</Button>
      </div>
    </template>
  </Section>
</template>
