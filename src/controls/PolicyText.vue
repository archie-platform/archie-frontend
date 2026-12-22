<script setup lang="ts">
import ActionError from "@/components/ui/action-error/ActionError.vue";
import { computed, onMounted, ref, watch } from "vue";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CodeBlockToken, useHighlightedCode } from "@/components/ui/code-block";
import { CodeTextarea } from "@/components/ui/code-textarea";
import { ReadError } from "@/components/ui/read-error";
import { Section } from "@/components/ui/section";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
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
const loaded = ref(false);
watch(() => latest.data.value, (p) => {
  if (p && !loaded.value) {
    text.value = p.body ?? "";
    base.value = p.version;
    loaded.value = true;
  }
});
const viewingOld = computed(() => !!picked.value && picked.value !== latest.data.value?.version);
const edited = computed(() => loaded.value && text.value !== (latest.data.value?.body ?? ""));
const activeText = computed(() => (viewingOld.value ? (old.data.value?.body ?? "") : text.value));
const highlighted = useHighlightedCode(
  () => (prose.value ? "" : activeText.value),
  () => "cedar",
);
const scrollTop = ref(0);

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
  loaded.value = false;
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
        <Timestamp :at="old.data.value.created_at" /><template v-if="old.data.value.created_by"><span class="mx-1">by</span><UserReference :id="old.data.value.created_by" /></template>
      </p>
      <CodeTextarea v-if="prose" :model-value="old.data.value?.body ?? ''" readonly class="min-h-64" spellcheck :aria-label="`${title}, version ${picked}`" />
      <div v-else class="relative overflow-hidden rounded-lg border border-input bg-background font-mono text-label leading-5">
        <div aria-hidden="true" class="pointer-events-none absolute inset-0 overflow-hidden px-3 py-2">
          <div :style="`transform:translateY(${-scrollTop}px)`">
            <div v-for="(line, i) in highlighted" :key="i" class="min-h-5 whitespace-pre-wrap break-words">
              <CodeBlockToken v-for="(token, j) in line" :key="j" :token="token" /><template v-if="!line.length">&nbsp;</template>
            </div>
          </div>
        </div>
        <textarea
          :value="old.data.value?.body ?? ''"
          readonly
          spellcheck="false"
          :aria-label="`${title}, version ${picked}`"
          class="relative z-10 min-h-64 w-full resize-y bg-transparent px-3 py-2 font-mono text-label leading-5 text-transparent caret-foreground outline-none"
          @scroll="(e) => (scrollTop = (e.target as HTMLTextAreaElement).scrollTop)"
        />
      </div>
    </template>
    <template v-else>
      <p v-if="latest.data.value.version" class="mb-2 text-caption text-fg-muted">
        <Timestamp :at="latest.data.value.created_at" /><template v-if="latest.data.value.created_by"><span class="mx-1">by</span><UserReference :id="latest.data.value.created_by" /></template>
      </p>
      <p v-if="prose" class="mb-2 text-caption text-fg-muted">One rule per line.</p>
      <CodeTextarea v-if="prose" v-model="text" class="min-h-64" spellcheck :aria-label="title" />
      <div v-else class="relative overflow-hidden rounded-lg border border-input bg-background font-mono text-label leading-5 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring">
        <div aria-hidden="true" class="pointer-events-none absolute inset-0 overflow-hidden px-3 py-2">
          <div :style="`transform:translateY(${-scrollTop}px)`">
            <div v-for="(line, i) in highlighted" :key="i" class="min-h-5 whitespace-pre-wrap break-words">
              <CodeBlockToken v-for="(token, j) in line" :key="j" :token="token" /><template v-if="!line.length">&nbsp;</template>
            </div>
          </div>
        </div>
        <textarea
          v-model="text"
          spellcheck="false"
          :aria-label="title"
          class="relative z-10 min-h-64 w-full resize-y bg-transparent px-3 py-2 font-mono text-label leading-5 text-transparent caret-foreground outline-none"
          @scroll="(e) => (scrollTop = (e.target as HTMLTextAreaElement).scrollTop)"
        />
      </div>
      <div class="mt-2 flex flex-wrap items-center justify-end gap-2">
        <ActionError v-if="publishError" :message="publishError" class="mr-auto text-caption text-danger" />
        <Button size="sm" variant="outline" :disabled="!edited || busy" :aria-label="`Discard ${title}`" @click="discard">Discard</Button>
        <Button size="sm" :disabled="!edited || busy" :aria-label="`Publish ${title}`" @click="publish">Publish</Button>
      </div>
    </template>
  </Section>
</template>
