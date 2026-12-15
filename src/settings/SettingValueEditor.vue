<script setup lang="ts">
import { computed } from "vue";

import { DurationInput } from "@/components/ui/duration-input";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { NumberField, NumberFieldContent, NumberFieldDecrement, NumberFieldIncrement, NumberFieldInput } from "@/components/ui/number-field";
import { SettingRow } from "@/components/ui/setting-row";
import { Switch } from "@/components/ui/switch";
import { TagsInput, TagsInputInput, TagsInputItem, TagsInputItemDelete, TagsInputItemText } from "@/components/ui/tags-input";
import { Textarea } from "@/components/ui/textarea";
import type { SettingField, SettingFieldItem } from "@/lib/api";
import OptionSelect from "@/components/OptionSelect.vue";

const props = withDefaults(defineProps<{
  spec: SettingField | SettingFieldItem;
  id: string;
  modelValue: unknown;
  nested?: boolean;
  controlLabel?: string;
}>(), { nested: false, controlLabel: undefined });
const emit = defineEmits<{ "update:modelValue": [value: unknown] }>();

const title = computed(() => ("label" in props.spec && props.spec.label) || ("key" in props.spec && props.spec.key) || props.controlLabel || "Item");
const nestedSecret = computed(() => "secret" in props.spec && props.spec.secret === true);
const required = computed(() => "required" in props.spec && props.spec.required === true);
const objectValue = computed(() => props.modelValue && typeof props.modelValue === "object" && !Array.isArray(props.modelValue)
  ? props.modelValue as Record<string, unknown>
  : {});
const listValue = computed(() => Array.isArray(props.modelValue) ? props.modelValue : []);
const tagItems = computed(() => {
  const value = props.modelValue;
  if (Array.isArray(value)) return value.map(String);
  return String(value ?? "").split(",").map((item) => item.trim()).filter(Boolean);
});
const numberValue = computed(() => {
  const value = String(props.modelValue ?? "");
  return value.trim() === "" || Number.isNaN(Number(value)) ? undefined : Number(value);
});
const options = computed(() => (props.spec.options ?? []).map((value) => ({ value, label: value })));
// Only a list of objects gets a row editor; a list of scalars is tags.
const typedList = computed(() => props.spec.type === "list" && !!props.spec.items && props.spec.items.type === "object");
const objectType = computed(() => props.spec.type === "object");

function initialValue(spec: SettingField | SettingFieldItem): unknown {
  if (spec.type === "object") return {};
  if (spec.type === "list" && spec.items) return [];
  if (spec.type === "boolean") return false;
  return "";
}
function setObjectField(key: string, value: unknown): void {
  const next = { ...objectValue.value };
  const field = props.spec.fields?.find((item) => item.key === key);
  if (!field?.required && (value === "" || value === undefined || value === null)) delete next[key];
  else next[key] = value;
  emit("update:modelValue", next);
}
function setListItem(index: number, value: unknown): void {
  const next = [...listValue.value];
  next[index] = value;
  emit("update:modelValue", next);
}
function addRow(): void {
  const item = props.spec.items;
  if (!item) return;
  emit("update:modelValue", [...listValue.value, initialValue(item)]);
}
function removeRow(index: number): void {
  emit("update:modelValue", listValue.value.filter((_, row) => row !== index));
}
function setTags(value: unknown[]): void {
  emit("update:modelValue", value.map(String));
}
function setNumber(value: number | undefined): void {
  emit("update:modelValue", value === undefined || Number.isNaN(value) ? "" : value);
}
</script>

<template>
  <p v-if="nested && nestedSecret" role="note" class="text-caption text-fg-muted">Nested secret fields are not supported.</p>
  <div v-else-if="objectType" :id="id" role="group" :aria-label="controlLabel || title" class="space-y-0">
    <SettingRow
      v-for="field in spec.fields ?? []"
      :key="field.key"
      :label="field.label || field.key"
      :for="`${id}-${field.key}`"
      :hint="field.description"
      class="md:grid-cols-1 md:gap-2"
    >
      <SettingValueEditor
        :id="`${id}-${field.key}`"
        :spec="field"
        :model-value="objectValue[field.key] ?? initialValue(field)"
        nested
        :control-label="field.label || field.key"
        @update:model-value="(value) => setObjectField(field.key, value)"
      />
    </SettingRow>
  </div>
  <div v-else-if="typedList" :id="id" role="group" :aria-label="controlLabel || title" class="space-y-3">
    <fieldset v-for="(item, index) in listValue" :key="index" class="rounded-md border border-border p-3">
      <legend class="px-1 text-caption font-medium">{{ `${title} ${index + 1}` }}</legend>
      <SettingValueEditor
        :id="`${id}-${index}`"
        :spec="spec.items!"
        :model-value="item"
        nested
        :control-label="`${title} ${index + 1}`"
        @update:model-value="(value) => setListItem(index, value)"
      />
      <Button type="button" size="sm" variant="ghost" class="mt-2" :aria-label="`Remove row ${index + 1} from ${title}`" @click="removeRow(index)">Remove row</Button>
    </fieldset>
    <Button type="button" size="sm" variant="outline" :aria-label="`Add row to ${title}`" @click="addRow">Add row</Button>
  </div>
  <div v-else-if="spec.type === 'list'" :id="id" role="group" :aria-label="controlLabel || title" class="contents">
    <TagsInput :model-value="tagItems" class="font-mono" @update:model-value="setTags">
      <TagsInputItem v-for="item in tagItems" :key="item" :value="item">
        <TagsInputItemText />
        <TagsInputItemDelete />
      </TagsInputItem>
      <TagsInputInput :aria-label="controlLabel || title" />
    </TagsInput>
  </div>
  <NumberField v-else-if="spec.type === 'number'" :id="id" :model-value="numberValue" class="w-40" @update:model-value="setNumber">
    <NumberFieldContent>
      <NumberFieldDecrement />
      <NumberFieldInput class="font-mono" :aria-label="controlLabel || title" :required="required" />
      <NumberFieldIncrement />
    </NumberFieldContent>
  </NumberField>
  <Switch v-else-if="spec.type === 'boolean'" :id="id" :model-value="modelValue === true || modelValue === 'true'" :aria-label="controlLabel || title" @update:model-value="(on) => emit('update:modelValue', on)" />
  <DurationInput v-else-if="spec.type === 'duration'" :id="id" :model-value="String(modelValue ?? '')" :aria-label="controlLabel || title" @update:model-value="(value) => emit('update:modelValue', value)" />
  <OptionSelect v-else-if="spec.type === 'select'" :id="id" :model-value="String(modelValue ?? '')" :options="options" @update:model-value="(value) => emit('update:modelValue', value)" />
  <Textarea v-else-if="spec.type === 'text'" :id="id" :model-value="String(modelValue ?? '')" rows="4" class="max-w-xl" :required="required" :aria-label="controlLabel || title" @update:model-value="(value) => emit('update:modelValue', String(value))" />
  <Input v-else :id="id" :model-value="String(modelValue ?? '')" class="max-w-md font-mono" :required="required" :aria-label="controlLabel || title" @update:model-value="(value) => emit('update:modelValue', String(value))" />
</template>
