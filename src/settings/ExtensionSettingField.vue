<script setup lang="ts">
import ActionError from "@/components/ui/action-error/ActionError.vue";
import { computed, ref, watch } from "vue";

import { Button } from "@/components/ui/button";
import { DurationInput } from "@/components/ui/duration-input";
import { Input } from "@/components/ui/input";
import { NumberField, NumberFieldContent, NumberFieldDecrement, NumberFieldIncrement, NumberFieldInput } from "@/components/ui/number-field";
import { Switch } from "@/components/ui/switch";
import { TagsInput, TagsInputInput, TagsInputItem, TagsInputItemDelete, TagsInputItemText } from "@/components/ui/tags-input";
import { Textarea } from "@/components/ui/textarea";
import type { SettingField } from "@/lib/api";
import OptionSelect from "@/components/OptionSelect.vue";
import SecretRefField from "./SecretRefField.vue";
import SettingValueEditor from "./SettingValueEditor.vue";
import { isStructuredSetting, readSettingValue, requiredSettingIssue, serializeSettingValue } from "./setting-values";

// Each host field crosses the API boundary as a string, even when its value is structured.
const props = withDefaults(defineProps<{ spec: SettingField; id: string; hasValue?: boolean }>(), { hasValue: true });
const model = defineModel<string>({ required: true });
const invalid = defineModel<boolean>("invalid", { default: false });

const structured = computed(() => isStructuredSetting(props.spec));
const structuredRead = computed(() => readSettingValue(props.spec, model.value, props.hasValue));
const structuredValue = computed(() => structuredRead.value.valid ? structuredRead.value.value : undefined);
const requiredIssue = computed(() => {
  if (structured.value) {
    if (!structuredRead.value.valid) return undefined;
    return requiredSettingIssue(props.spec, structuredRead.value.value, props.hasValue);
  }
  return requiredSettingIssue(props.spec, model.value, props.hasValue);
});
const repairing = ref(false);
const repairDraft = ref("");
const repairError = ref("");
watch(() => structured.value && (!structuredRead.value.valid || !!requiredIssue.value), (value) => { invalid.value = value; }, { immediate: true });

function startRepair(): void {
  repairDraft.value = model.value;
  repairError.value = "";
  repairing.value = true;
}
function applyRepair(): void {
  const result = readSettingValue(props.spec, repairDraft.value, repairDraft.value.trim() !== "");
  if (!result.valid) {
    repairError.value = result.message;
    return;
  }
  model.value = serializeSettingValue(props.spec, result.value);
  invalid.value = false;
  repairing.value = false;
  repairError.value = "";
}
function cancelRepair(): void {
  repairing.value = false;
  repairError.value = "";
}
const secretRef = computed(() => {
  const [engine = "", ...rest] = model.value.split(":");
  return { engine, key: rest.join(":") };
});
function setSecretRef(value: { engine: string; key: string }): void {
  model.value = value.engine || value.key ? `${value.engine}:${value.key}` : "";
}
function setStructured(value: unknown): void {
  model.value = serializeSettingValue(props.spec, value);
}
const number = computed(() => (model.value.trim() === "" || Number.isNaN(Number(model.value)) ? undefined : Number(model.value)));
function setNumber(value: number | undefined): void {
  model.value = value === undefined || Number.isNaN(value) ? "" : String(value);
}
const items = computed(() => model.value.split(",").map((item) => item.trim()).filter(Boolean));
const options = computed(() => (props.spec.options ?? []).map((value) => ({ value, label: value })));
</script>

<template>
  <div v-if="spec.secret" :id="id" role="group" :aria-label="spec.label || spec.key" class="contents">
    <SecretRefField :model-value="secretRef" :id-prefix="id" @update:model-value="setSecretRef" />
  </div>
  <div v-else-if="structured && !structuredRead.valid" :id="id" role="group" :aria-label="spec.label || spec.key" class="space-y-2">
    <p role="alert" class="text-caption text-danger">{{ structuredRead.message }}</p>
    <template v-if="repairing">
      <label :for="`${id}-repair`" class="text-caption text-fg-subtle">Stored JSON value</label>
      <Textarea :id="`${id}-repair`" v-model="repairDraft" aria-label="Repair raw JSON" rows="5" class="max-w-xl font-mono" />
      <div class="flex flex-wrap gap-2">
        <Button type="button" size="sm" @click="applyRepair">Apply repaired value</Button>
        <Button type="button" size="sm" variant="ghost" @click="cancelRepair">Cancel</Button>
      </div>
      <ActionError v-if="repairError" :message="repairError" class="text-caption text-danger" />
    </template>
    <Button v-else type="button" size="sm" variant="outline" @click="startRepair">Repair value</Button>
  </div>
  <div v-else-if="structured" class="space-y-2">
    <SettingValueEditor :id="id" :spec="spec" :model-value="structuredValue" @update:model-value="setStructured" />
    <ActionError v-if="requiredIssue" :message="requiredIssue" class="text-caption text-danger" />
  </div>
  <NumberField v-else-if="spec.type === 'number'" :id="id" :model-value="number" class="w-40" @update:model-value="setNumber">
    <NumberFieldContent>
      <NumberFieldDecrement />
      <NumberFieldInput class="font-mono" />
      <NumberFieldIncrement />
    </NumberFieldContent>
  </NumberField>
  <Switch v-else-if="spec.type === 'boolean'" :id="id" :model-value="model === 'true'" @update:model-value="(on) => (model = on ? 'true' : 'false')" />
  <DurationInput v-else-if="spec.type === 'duration'" :id="id" :model-value="model" @update:model-value="(value) => (model = value)" />
  <div v-else-if="spec.type === 'list'" :id="id" role="group" :aria-label="spec.label || spec.key" class="contents">
    <TagsInput :model-value="items" class="font-mono" @update:model-value="(list) => (model = list.map(String).join(','))">
      <TagsInputItem v-for="item in items" :key="item" :value="item">
        <TagsInputItemText />
        <TagsInputItemDelete />
      </TagsInputItem>
      <TagsInputInput :aria-label="spec.label || spec.key" />
    </TagsInput>
  </div>
  <OptionSelect v-else-if="spec.type === 'select'" :id="id" :model-value="model" :options="options" @update:model-value="(value) => (model = value)" />
  <Textarea v-else-if="spec.type === 'text'" :id="id" :model-value="model" rows="6" class="max-w-xl" :required="spec.required" @update:model-value="(value) => (model = String(value))" />
  <Input v-else :id="id" v-model="model" class="max-w-md font-mono" :required="spec.required" />
</template>
