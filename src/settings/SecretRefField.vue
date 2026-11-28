<script setup lang="ts">
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Label } from "@/components/ui/label";
import { computed, ref, watch } from "vue";
import { useIntervalFn } from "@vueuse/core";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { SecretReference } from "@/components/ui/secret-reference";
import { Select, SelectContent, SelectGroup, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { useSecretEnginesStore } from "@/stores/secret-engines";

/** Where a secret lives. Archie resolves it; the value never reaches the UI. */
interface SecretRef {
  engine: string;
  key: string;
}

// resolved stays unset until something actually resolves the reference: a
// filled-in engine and key says nothing about whether the secret exists.
// fallback names where the key comes from when no reference is set (a
// provider's environment variable).
withDefaults(
  defineProps<{ resolved?: boolean; disabled?: boolean; idPrefix: string; fallback?: string }>(),
  { resolved: undefined, fallback: undefined },
);
const model = defineModel<SecretRef>({ required: true });
// The bound reference belongs to a settings form, so an edit emits a new one
// rather than writing into it: a write in place never reaches the form.
function patch(change: Partial<SecretRef>): void {
  model.value = { ...model.value, ...change };
}
const editing = ref(false);
const engines = useSecretEnginesStore();
const missing = computed(() => !!engines.engines && !!model.value.engine && !engines.engines.some((engine) => engine.name === model.value.engine));
watch(editing, (open) => { if (open) void engines.load(); });
useIntervalFn(() => { if (editing.value) void engines.load(); }, 15_000);
</script>

<template>
  <div v-if="!editing && !model.engine && !model.key" class="flex h-9 items-center gap-3 text-label">
    <span class="min-w-0 truncate" :class="fallback ? 'font-mono text-caption text-fg-muted' : 'text-fg-subtle'">{{ fallback ?? "Not set" }}</span>
    <Button variant="outline" size="sm" :disabled="disabled" @click="editing = true">Set reference</Button>
  </div>
  <div v-else-if="!editing">
    <SecretReference
      :engine="model.engine || 'unset'"
      :secret-key="model.key || 'unset'"
      :resolved="resolved"
      :disabled="disabled"
      @change="editing = true"
    />
  </div>
  <div v-else class="flex flex-wrap items-end gap-2">
    <Label class="grid gap-1 text-caption text-fg-subtle">Engine
      <Select :model-value="model.engine" :disabled="disabled" @update:model-value="(engine) => patch({ engine: String(engine ?? '') })">
        <SelectTrigger :id="`${idPrefix}-engine`" class="font-mono"><SelectValue placeholder="Choose engine" /></SelectTrigger>
        <SelectContent><SelectGroup>
          <SelectItem v-for="engine in engines.engines ?? []" :key="engine.name" :value="engine.name">{{ engine.name }}</SelectItem>
          <SelectItem v-if="model.engine && (missing || engines.engines === null)" :value="model.engine">{{ model.engine }}{{ missing ? ' · not installed' : '' }}</SelectItem>
        </SelectGroup></SelectContent>
      </Select>
    </Label>
    <Label class="grid min-w-48 flex-1 gap-1 text-caption text-fg-subtle">Key
      <Input :id="`${idPrefix}-key`" :model-value="model.key" class="font-mono" :disabled="disabled" @update:model-value="(key) => patch({ key: String(key) })" />
    </Label>
    <Button variant="ghost" size="sm" @click="editing = false">Done</Button>
  </div>
  <Alert v-if="editing && engines.error" variant="destructive" class="mt-1"><AlertDescription>{{ engines.error }}</AlertDescription></Alert>
</template>
