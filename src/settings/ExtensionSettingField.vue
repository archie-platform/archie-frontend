<script setup lang="ts">
import { computed } from "vue";

import { DurationInput } from "@/components/ui/duration-input";
import { Input } from "@/components/ui/input";
import { NumberField, NumberFieldContent, NumberFieldDecrement, NumberFieldIncrement, NumberFieldInput } from "@/components/ui/number-field";
import { Textarea } from "@/components/ui/textarea";
import { Switch } from "@/components/ui/switch";
import { TagsInput, TagsInputInput, TagsInputItem, TagsInputItemDelete, TagsInputItemText } from "@/components/ui/tags-input";
import type { ExtensionSettingSpec } from "@/stores/extensions";
import OptionSelect from "@/components/OptionSelect.vue";
import SecretRefField from "./SecretRefField.vue";

// One typed setting. Every type reads and writes the string the server stores.
const props = defineProps<{ spec: ExtensionSettingSpec; id: string }>();
const model = defineModel<string>({ required: true });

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
</script>

<template>
  <div v-if="spec.secret" :id="id" role="group" :aria-label="spec.label" class="contents">
    <SecretRefField :model-value="secretRef" :id-prefix="id" @update:model-value="setSecretRef" />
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
  <div v-else-if="spec.type === 'list'" :id="id" role="group" :aria-label="spec.label" class="contents">
    <TagsInput :model-value="items" class="font-mono" @update:model-value="(list) => (model = list.map(String).join(','))">
      <TagsInputItem v-for="item in items" :key="item" :value="item">
        <TagsInputItemText />
        <TagsInputItemDelete />
      </TagsInputItem>
      <TagsInputInput :aria-label="spec.label" />
    </TagsInput>
  </div>
  <OptionSelect v-else-if="spec.type === 'select'" :id="id" :model-value="model" :options="options" @update:model-value="(value) => (model = value)" />
  <Textarea v-else-if="spec.type === 'text'" :id="id" :model-value="model" rows="6" class="max-w-xl" @update:model-value="(value) => (model = String(value))" />
  <Input v-else :id="id" v-model="model" class="max-w-md font-mono" />
</template>
