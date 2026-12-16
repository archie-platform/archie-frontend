<script setup lang="ts">
definePage({
  name: "org-instructions",
  meta: {
    section: "org_config",
    label: "Instructions",
    navPath: "/org",
    description: "Standing instructions given to every agent in the organisation.",
  },
});

import { computed, onMounted, ref, watch } from "vue";
import ActionError from "@/components/ui/action-error/ActionError.vue";
import ChangedBy from "@/components/ChangedBy.vue";
import { ReadError } from "@/components/ui/read-error";
import { Section } from "@/components/ui/section";
import { Textarea } from "@/components/ui/textarea";
import PageHeader from "@/base/PageHeader.vue";
import { api } from "@/lib/api";
import { useRead } from "@/lib/use-read";
import { useSettingsStore } from "@/stores/settings";

const KIND = "org-instructions";
const MAX_BYTES = 8192;
const store = useSettingsStore();
const { data, error, reload } = useRead(api.instructions);
const changed = ref<{ at?: string; by?: string }>({});
const noteChanged = (saved: { updated_at?: string; updated_by?: string }) => {
  changed.value = { at: saved.updated_at, by: saved.updated_by };
};
watch(data, (saved) => {
  if (saved === undefined) return;
  noteChanged(saved);
  store.trackModuleSetting(KIND, {
    title: "Instructions",
    saved: { text: saved.text },
    read: async () => ({ text: (await api.instructions()).text }),
    write: async ({ text }) => {
      const written = await api.saveInstructions(text);
      noteChanged(written);
      return { text: written.text };
    },
    validate: ({ text }) => new TextEncoder().encode(text).length <= MAX_BYTES ? [] : [
      { path: "text", label: "Instructions", message: "Must be at most 8 KiB." },
    ],
  });
});
onMounted(reload);

const draft = computed(() => store.draftValue(KIND) as { text: string } | undefined);
const text = computed({
  get: () => draft.value?.text ?? "",
  set: (value: string) => store.setDraftValue(KIND, { text: value }),
});
const chars = computed(() => text.value.length);
const saveError = computed(() => store.pageErrorFor(KIND));
</script>

<template>
  <div>
    <PageHeader title="Instructions" />
    <ReadError v-if="error" :message="error" retry-label="Retry" class="mb-4" @retry="reload" />
    <ActionError v-if="saveError" :message="saveError" class="mb-4" />
    <Section v-if="draft">
      <Textarea
        id="instructions-text"
        v-model="text"
        :rows="18"
        class="mt-1 font-mono text-label"
        aria-label="Instructions"
        :aria-invalid="store.issuesFor(KIND).length > 0"
        :disabled="store.savingDrafts"
      />
      <div class="mt-1.5 flex flex-wrap items-center justify-between gap-2">
        <p class="text-caption text-fg-subtle">{{ chars.toLocaleString() }} chars · ~{{ Math.round(chars / 4).toLocaleString() }} tokens</p>
        <ChangedBy :at="changed.at" :by="changed.by" />
      </div>
    </Section>
  </div>
</template>
