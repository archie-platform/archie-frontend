<script setup lang="ts">
import { Search, X } from "@lucide/vue";

import { Button } from "@/components/ui/button";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { useSysQuery } from "@/lib/sys-query";

const props = defineProps<{
  /** The control's accessible name, like "Filter guards". */
  label: string;
  /** What the list accepts, comma separated, for the title. */
  fields: string;
  /** A condition in the list's own vocabulary, shown in the tooltip. */
  example: string;
}>();

const { query, draft, commit, clear } = useSysQuery();
</script>

<template>
  <form class="w-56 max-sm:w-full" @submit.prevent="commit">
    <InputGroup>
      <InputGroupAddon><Search /></InputGroupAddon>
      <InputGroupInput
        v-model="draft"
        :aria-label="label"
        placeholder="Filter"
        :title="`Filter on ${fields}, for example ${example}`"
      />
      <InputGroupAddon v-if="query" align="inline-end">
        <Button type="button" variant="ghost" size="icon-xs" aria-label="Clear filter" title="Clear filter" @click="clear"><X /></Button>
      </InputGroupAddon>
    </InputGroup>
  </form>
</template>
