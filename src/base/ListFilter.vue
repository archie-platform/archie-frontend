<script setup lang="ts">
import { computed, ref } from "vue";
import { ListFilter as FilterIcon, Search, X } from "@lucide/vue";

import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Field, FieldLabel } from "@/components/ui/field";
import { Input } from "@/components/ui/input";
import { FILTER_OPERATORS, conditionFor, type FilterOperator } from "@/lib/filter-term";
import { useSysQuery } from "@/lib/sys-query";

const props = defineProps<{
  /** The control's accessible name, like "Filter guards". */
  label: string;
  /** What the list accepts, comma separated, for the title and the picker. */
  fields: string;
  /** A condition in the list's own vocabulary, shown in the tooltip. */
  example: string;
}>();

const { query, draft, commit, clear } = useSysQuery();

// The picker writes the same sys_query term the raw field accepts, so either
// way lands on one URL parameter.
const names = computed(() => props.fields.split(",").map((field) => field.trim()).filter(Boolean));
const picking = ref(false);
const field = ref("");
const operator = ref<FilterOperator>("is");
const value = ref("");
const chosenField = computed(() => field.value || names.value[0] || "");

function apply(): void {
  const condition = conditionFor(chosenField.value, operator.value, value.value);
  if (!condition) return;
  draft.value = condition;
  commit();
  picking.value = false;
}
</script>

<template>
  <form class="flex w-56 max-sm:w-full" @submit.prevent="commit">
    <InputGroup>
      <InputGroupAddon><Search /></InputGroupAddon>
      <InputGroupInput
        v-model="draft"
        :aria-label="label"
        placeholder="Filter"
        :title="`Filter on ${fields}, for example ${example}`"
      />
      <InputGroupAddon align="inline-end">
        <Popover v-model:open="picking">
          <PopoverTrigger as-child>
            <Button type="button" variant="ghost" size="icon-xs" :aria-label="`Build a filter for ${label.toLowerCase()}`" title="Build a filter">
              <FilterIcon />
            </Button>
          </PopoverTrigger>
          <PopoverContent align="end" class="w-72">
            <form class="flex flex-col gap-2" @submit.prevent="apply">
              <Field>
                <FieldLabel for="filter-field">Field</FieldLabel>
                <Select v-model="field">
                  <SelectTrigger id="filter-field" class="w-full"><SelectValue :placeholder="chosenField" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem v-for="name in names" :key="name" :value="name">{{ name }}</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel for="filter-operator">Comparison</FieldLabel>
                <Select v-model="operator">
                  <SelectTrigger id="filter-operator" class="w-full"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    <SelectItem v-for="op in FILTER_OPERATORS" :key="op" :value="op">{{ op }}</SelectItem>
                  </SelectContent>
                </Select>
              </Field>
              <Field>
                <FieldLabel for="filter-value">Value</FieldLabel>
                <Input id="filter-value" v-model="value" required />
              </Field>
              <div class="flex justify-end gap-2">
                <Button type="button" variant="ghost" size="sm" @click="picking = false">Cancel</Button>
                <Button type="submit" size="sm" :disabled="!chosenField || !value.trim()">Apply</Button>
              </div>
            </form>
          </PopoverContent>
        </Popover>
        <Button v-if="query" type="button" variant="ghost" size="icon-xs" aria-label="Clear filter" title="Clear filter" @click="clear"><X /></Button>
      </InputGroupAddon>
    </InputGroup>
  </form>
</template>
