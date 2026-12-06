<script setup lang="ts">
import { computed } from "vue";
import { Plus, Trash2 } from "@lucide/vue";

import { Button } from "@/components/ui/button";
import { DurationInput } from "@/components/ui/duration-input";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NumberField, NumberFieldContent, NumberFieldDecrement, NumberFieldIncrement, NumberFieldInput } from "@/components/ui/number-field";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { TagsInput, TagsInputInput, TagsInputItem, TagsInputItemDelete, TagsInputItemText } from "@/components/ui/tags-input";
import type { ExtensionSettingSpec } from "@/stores/extensions";
import OptionSelect from "@/components/OptionSelect.vue";
import { decodeList, decodeObject, encodeList, encodeObject, textFromValue, valueFromText, wireKind } from "./structured-value";
import SecretRefField from "./SecretRefField.vue";

// One typed setting. Every type reads and writes the string the server stores;
// an object or a list of objects stores JSON there and is edited as rows of
// typed fields, which this component renders by recursing into itself.
const props = defineProps<{ spec: ExtensionSettingSpec; id: string }>();
const model = defineModel<string>({ required: true });

const kind = computed(() => props.spec.type ?? "string");
const item = computed(() => props.spec.items);
const object = computed(() => decodeObject(model.value));
const rows = computed(() => decodeList(model.value));
// An item that is itself a list keeps a spec to recurse with; object items
// render their declared fields instead.
const itemFields = computed(() => props.spec.items?.fields ?? []);
const itemSpec = computed<ExtensionSettingSpec | null>(() => {
  const declared = item.value;
  if (!declared || declared.type === "object") return null;
  return { key: props.spec.key, label: props.spec.label, type: declared.type, options: declared.options ?? undefined, items: declared.items ?? undefined };
});
// An item that is a plain value is edited as tags; only an object item needs a
// row of its own fields.
const itemIsValue = computed(() => !!item.value && !item.value.items && item.value.type !== "object");
const rowText = computed(() => decodeList(model.value).map((value) => textFromValue(value)));

const secretRef = computed(() => {
  const [engine = "", ...rest] = model.value.split(":");
  return { engine, key: rest.join(":") };
});
function setSecretRef(value: { engine: string; key: string }): void {
  model.value = value.engine || value.key ? `${value.engine}:${value.key}` : "";
}
const number = computed(() => (model.value.trim() === "" || Number.isNaN(Number(model.value)) ? undefined : Number(model.value)));
function setNumber(value: number | undefined): void {
  model.value = value === undefined || Number.isNaN(value) ? "" : String(value);
}
const items = computed(() => model.value.split(",").map((item) => item.trim()).filter(Boolean));
const options = computed(() => (props.spec.options ?? []).map((value) => ({ value, label: value })));

/** wireKindOf is the wire kind of a field, so a value nested in JSON becomes
 * the number or boolean the server validates it as. */
function wireKindOf(spec: ExtensionSettingSpec): string {
  return wireKind(spec.type, !!spec.items);
}

function writeObjectField(child: ExtensionSettingSpec, text: string): void {
  const next = { ...object.value };
  const value = valueFromText(text, wireKindOf(child));
  if (value === undefined) delete next[child.key];
  else next[child.key] = value;
  model.value = encodeObject(next);
}

function writeRowField(index: number, child: ExtensionSettingSpec, text: string): void {
  const next = [...rows.value];
  const row = { ...((next[index] as Record<string, unknown> | undefined) ?? {}) };
  const value = valueFromText(text, wireKindOf(child));
  if (value === undefined) delete row[child.key];
  else row[child.key] = value;
  next[index] = row;
  model.value = encodeList(next);
}

function writeRow(index: number, text: string): void {
  const next = [...rows.value];
  const value = valueFromText(text, itemSpec.value ? wireKindOf(itemSpec.value) : "string");
  if (value === undefined) next.splice(index, 1);
  else next[index] = value;
  model.value = encodeList(next);
}

function addRow(): void {
  model.value = encodeList([...rows.value, item.value?.type === "object" ? {} : ""]);
}

function setRowText(values: string[]): void {
  const spec = itemSpec.value;
  model.value = encodeList(values.map((value) => valueFromText(value, spec ? wireKindOf(spec) : "string")));
}

function removeRow(index: number): void {
  const next = [...rows.value];
  next.splice(index, 1);
  model.value = encodeList(next);
}
</script>

<template>
  <div v-if="spec.secret" :id="id" role="group" :aria-label="spec.label" class="contents">
    <SecretRefField :model-value="secretRef" :id-prefix="id" @update:model-value="setSecretRef" />
  </div>
  <NumberField v-else-if="kind === 'number'" :id="id" :model-value="number" class="w-40" @update:model-value="setNumber">
    <NumberFieldContent>
      <NumberFieldDecrement />
      <NumberFieldInput class="font-mono" />
      <NumberFieldIncrement />
    </NumberFieldContent>
  </NumberField>
  <Switch v-else-if="kind === 'boolean'" :id="id" :model-value="model === 'true'" @update:model-value="(on) => (model = on ? 'true' : 'false')" />
  <DurationInput v-else-if="kind === 'duration'" :id="id" :model-value="model" @update:model-value="(value) => (model = value)" />
  <div v-else-if="kind === 'object'" :id="id" role="group" :aria-label="spec.label" class="space-y-3">
    <div v-for="child in spec.fields ?? []" :key="child.key">
      <Label :for="`${id}-${child.key}`" class="text-caption text-fg-subtle">{{ child.label || child.key }}</Label>
      <p v-if="child.description" class="text-caption text-fg-subtle">{{ child.description }}</p>
      <ExtensionSettingField
        :id="`${id}-${child.key}`"
        :spec="child"
        :model-value="textFromValue(object[child.key])"
        @update:model-value="(text: string) => writeObjectField(child, text)"
      />
    </div>
  </div>
  <div v-else-if="kind === 'list' && item && itemIsValue" :id="id" role="group" :aria-label="spec.label" class="contents">
    <TagsInput :model-value="rowText" class="font-mono" @update:model-value="(values) => setRowText(values.map(String))">
      <TagsInputItem v-for="value in rowText" :key="value" :value="value">
        <TagsInputItemText />
        <TagsInputItemDelete />
      </TagsInputItem>
      <TagsInputInput :aria-label="spec.label" />
    </TagsInput>
  </div>
  <div v-else-if="kind === 'list' && item" :id="id" role="group" :aria-label="spec.label" class="space-y-2">
    <div v-for="(row, index) in rows" :key="index" class="flex items-start gap-2 rounded-lg border border-border p-2">
      <div v-if="itemFields.length" class="grid flex-1 gap-2 sm:grid-cols-2">
        <div v-for="child in itemFields" :key="child.key">
          <Label :for="`${id}-${index}-${child.key}`" class="text-caption text-fg-subtle">{{ child.label || child.key }}</Label>
          <ExtensionSettingField
            :id="`${id}-${index}-${child.key}`"
            :spec="child"
            :model-value="textFromValue((row as Record<string, unknown>)[child.key])"
            @update:model-value="(text: string) => writeRowField(index, child, text)"
          />
        </div>
      </div>
      <div v-else-if="itemSpec" class="flex-1">
        <ExtensionSettingField
          :id="`${id}-${index}`"
          :spec="itemSpec"
          :model-value="textFromValue(row)"
          @update:model-value="(text: string) => writeRow(index, text)"
        />
      </div>
      <Button type="button" variant="ghost" size="icon-sm" :aria-label="`Remove ${spec.label || spec.key} row ${index + 1}`" @click="removeRow(index)">
        <Trash2 />
      </Button>
    </div>
    <Button type="button" variant="outline" size="sm" @click="addRow"><Plus /> Add {{ spec.label || spec.key }}</Button>
  </div>
  <div v-else-if="kind === 'list'" :id="id" role="group" :aria-label="spec.label" class="contents">
    <TagsInput :model-value="items" class="font-mono" @update:model-value="(list) => (model = list.map(String).join(','))">
      <TagsInputItem v-for="item in items" :key="item" :value="item">
        <TagsInputItemText />
        <TagsInputItemDelete />
      </TagsInputItem>
      <TagsInputInput :aria-label="spec.label" />
    </TagsInput>
  </div>
  <OptionSelect v-else-if="kind === 'select'" :id="id" :model-value="model" :options="options" @update:model-value="(value) => (model = value)" />
  <Textarea v-else-if="kind === 'text'" :id="id" :model-value="model" rows="6" class="max-w-xl" @update:model-value="(value) => (model = String(value))" />
  <Input v-else :id="id" v-model="model" class="max-w-md font-mono" />
</template>
