<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import type { DurationUnit } from "./duration";
import {
  DURATION_UNITS,
  formatGoDuration,
  joinDuration,
  parseGoDuration,
  splitDuration,
} from "./duration";

const props = defineProps<{
  id?: string;
  disabled?: boolean;
  units?: DurationUnit[];
  /** Set by a Field in an error state; reaches the input, not the wrapper. */
  ariaInvalid?: boolean | "true" | "false";
}>();
const model = defineModel<string>({ required: true });

const units = computed(() => props.units ?? DURATION_UNITS);
const amount = ref<string | number>(0);
const invalid = computed(() => amount.value !== "" && (!Number.isFinite(Number(amount.value)) || Number(amount.value) < 0));
const unit = ref<DurationUnit>("s");

watch(
  model,
  (text) => {
    const ms = parseGoDuration(text ?? "");
    if (ms === null) { amount.value = text ?? ""; return; }
    if (amount.value !== "" && !invalid.value && joinDuration(Number(amount.value), unit.value) === ms) return;
    const split = splitDuration(ms);
    unit.value = units.value.includes(split.unit) ? split.unit : (units.value[0] ?? "s");
    amount.value = ms / joinDuration(1, unit.value);
  },
  { immediate: true },
);

function emitChange() {
  if (amount.value === "" || invalid.value) {
    model.value = String(amount.value);
    return;
  }
  model.value = formatGoDuration(joinDuration(Number(amount.value), unit.value));
}
</script>

<template>
  <div class="w-48">
    <InputGroup>
      <InputGroupInput
        :id="id"
        :model-value="amount"
        type="text"
        :aria-label="id ? undefined : 'Duration'"
        :aria-invalid="invalid || ariaInvalid === true || ariaInvalid === 'true' ? true : undefined"
        @update:model-value="(value: string | number) => { amount = value; emitChange(); }"
        inputmode="decimal"
        class="font-mono"
        :disabled="disabled"
      />
      <InputGroupAddon align="inline-end">
        <select
          v-model="unit"
          aria-label="Unit"
          class="h-8 min-w-8 rounded-sm bg-transparent px-1 font-mono text-caption text-fg-muted outline-none focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring"
          :disabled="disabled"
          @change="emitChange"
        >
          <option v-for="u in units" :key="u" :value="u">{{ u }}</option>
        </select>
      </InputGroupAddon>
    </InputGroup>
    <p v-if="invalid" role="alert" class="mt-1 text-caption text-danger">Enter a number zero or greater.</p>
  </div>
</template>
