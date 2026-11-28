<script setup lang="ts">
import { computed, ref } from "vue";
import { Plus, Trash2 } from "@lucide/vue";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Switch } from "@/components/ui/switch";
import OptionSelect from "@/components/OptionSelect.vue";
import { errors } from "../copy/errors/index.ts";
import { declaredSpecs, setWorkflowField, type InputSpec } from "./workflow-edit";

// A workflow's declared inputs or outputs: name, type and whether required.
const props = defineProps<{ yaml: string; field: "inputs" | "outputs" }>();
const emit = defineEmits<{ "update:yaml": [string] }>();

type Spec = InputSpec;
const TYPES = ["string", "number", "bool", "object", "array", "any"].map((value) => ({ value, label: value }));

const list = computed(() => declaredSpecs(props.yaml, props.field));
function write(entries: [string, Spec][]): void {
  emit("update:yaml", setWorkflowField(props.yaml, props.field, Object.fromEntries(entries.filter(([name]) => name))));
}
function edit(index: number, name: string, spec: Spec): void {
  write(list.value.map((entry, i) => (i === index ? [name, spec] : entry)));
}
// A rename to blank or onto another entry's name would drop an entry, so it is
// refused: the field goes back to the old name and says why.
const nameError = ref<{ index: number; message: string } | null>(null);
// The input keeps what was typed; remounting the rows shows the kept name.
const resets = ref(0);
function rename(index: number, input: HTMLInputElement, spec: Spec): void {
  const name = input.value.trim();
  const current = list.value[index]?.[0] ?? "";
  const message = !name
    ? errors.workflows.specList.nameRequired
    : list.value.some(([other], i) => i !== index && other === name)
      ? errors.workflows.specList.nameTaken(name)
      : "";
  if (message) {
    nameError.value = { index, message };
    resets.value++;
    return;
  }
  nameError.value = null;
  if (name !== current) edit(index, name, spec);
}
function add(): void {
  const stem = props.field.slice(0, -1);
  let n = list.value.length + 1;
  while (list.value.some(([name]) => name === `${stem}_${n}`)) n++;
  write([...list.value, [`${stem}_${n}`, { type: "string" }]]);
}
</script>

<template>
  <section class="space-y-1.5">
    <div class="flex items-center text-caption font-medium text-fg-muted">
      {{ field === "inputs" ? "Inputs" : "Outputs" }}
      <Button type="button" variant="ghost" size="xs" class="ml-auto" @click="add"><Plus data-icon="inline-start" />Add</Button>
    </div>
    <div v-if="list.length" class="divide-y divide-border rounded-md border border-border">
      <div v-for="([name, spec], i) in list" :key="`${i}-${resets}`" class="px-2 py-1.5">
        <div class="flex items-center gap-2">
        <Input :model-value="name" class="h-8 min-w-0 flex-1 font-mono text-caption" :aria-label="`${field} name`" :aria-invalid="nameError?.index === i || undefined" @change="rename(i, $event.target as HTMLInputElement, spec)" />
        <OptionSelect :model-value="spec.type ?? 'string'" :options="TYPES" class="w-24" :aria-label="`${name} type`" @update:model-value="edit(i, name, { ...spec, type: $event })" />
        <Switch :model-value="spec.required === true" :title="spec.required ? 'Required' : 'Optional'" :aria-label="`${name} required`" @update:model-value="edit(i, name, { ...spec, required: $event || undefined })" />
        <Button type="button" variant="ghost" size="icon-xs" :aria-label="`Remove ${name}`" @click="write(list.filter((_, j) => j !== i))"><Trash2 /></Button>
        </div>
        <p v-if="nameError?.index === i" class="mt-1 text-caption text-danger" role="alert">{{ nameError.message }}</p>
      </div>
    </div>
  </section>
</template>
