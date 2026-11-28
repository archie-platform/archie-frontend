<script setup lang="ts">
import { computed, ref } from "vue";
import { ChevronsUpDown } from "@lucide/vue";

import { Button } from "@/components/ui/button";
import { Command, CommandEmpty, CommandInput, CommandItem, CommandList } from "@/components/ui/command";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

/**
 * A searchable IANA time zone picker. With `emptyLabel`, the empty value is
 * offered first under that label.
 */
const props = defineProps<{ id?: string; emptyLabel?: string; ariaLabel?: string }>();
const model = defineModel<string>({ required: true });

const open = ref(false);
const zones = computed(() => {
  const listed = Intl.supportedValuesOf("timeZone");
  return listed.includes("UTC") ? listed : ["UTC", ...listed];
});
const label = computed(() => model.value || props.emptyLabel || "UTC");

function choose(value: string): void {
  model.value = value;
  open.value = false;
}
</script>

<template>
  <Popover v-model:open="open">
    <PopoverTrigger as-child>
      <Button :id="id" type="button" variant="outline" class="w-64 justify-between border-input bg-card font-normal" :aria-label="ariaLabel" role="combobox" :aria-expanded="open">
        <span class="truncate">{{ label }}</span><ChevronsUpDown data-icon="inline-end" />
      </Button>
    </PopoverTrigger>
    <PopoverContent align="start" class="w-64 p-0">
      <Command>
        <CommandInput placeholder="Search zones" />
        <CommandList>
          <CommandEmpty>No zone matches.</CommandEmpty>
          <CommandItem v-if="emptyLabel" value="" @select="choose('')">{{ emptyLabel }}</CommandItem>
          <CommandItem v-for="zone in zones" :key="zone" :value="zone" @select="choose(zone)">{{ zone }}</CommandItem>
        </CommandList>
      </Command>
    </PopoverContent>
  </Popover>
</template>
