<script setup lang="ts">
import { computed, ref } from "vue";
import { ComboboxAnchor, ComboboxContent, ComboboxInput, ComboboxItem, ComboboxPortal, ComboboxRoot, ComboboxViewport } from "reka-ui";
import { cn } from "@/lib/utils";
import { inputClass } from "@/components/ui/input/classes";

defineOptions({ inheritAttrs: false });
const props = defineProps<{ options: string[]; class?: string; describe?: (option: string) => string }>();
const model = defineModel<string>({ default: "" });
const typed = ref(false);

const described = (option: string) => props.describe?.(option) ?? "";
const shown = computed(() => {
  const needle = typed.value ? model.value.toLowerCase() : "";
  return props.options.filter((o) => `${o} ${described(o)}`.toLowerCase().includes(needle)).slice(0, 50);
});

// The listbox claims Home and End for its items; in a text field they move the caret.
function caret(event: KeyboardEvent, end: boolean) {
  const input = event.target as HTMLInputElement;
  const at = end ? input.value.length : 0;
  input.setSelectionRange(at, at);
  input.scrollLeft = end ? input.scrollWidth : 0;
}

function type(value: string) {
  typed.value = true;
  model.value = value;
}
</script>

<template>
  <ComboboxRoot v-model="model" ignore-filter open-on-focus :display-value="(v: string) => v" @update:open="typed = false">
    <ComboboxAnchor as-child>
      <ComboboxInput as-child :model-value="model" @update:model-value="type">
        <input v-bind="$attrs" data-slot="input" autocomplete="off" @keydown.home="caret($event, false)" @keydown.end="caret($event, true)" :class="cn(inputClass, props.class)" />
      </ComboboxInput>
    </ComboboxAnchor>
    <ComboboxPortal>
      <ComboboxContent
        v-if="shown.length"
        position="popper"
        :side-offset="4"
        class="z-50 max-h-60 w-(--reka-combobox-trigger-width) min-w-72 overflow-hidden rounded-lg bg-popover text-popover-foreground shadow-md ring-1 ring-foreground/10"
      >
        <ComboboxViewport class="max-h-60 overflow-y-auto p-1">
          <ComboboxItem
            v-for="option in shown"
            :key="option"
            :value="option"
            class="relative flex w-full cursor-default items-baseline justify-between gap-3 rounded-md px-1.5 py-1 font-mono text-label outline-hidden select-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
          >
            <span class="truncate">{{ option }}</span>
            <span v-if="described(option)" class="min-w-0 truncate text-caption font-sans text-fg-subtle">{{ described(option) }}</span>
          </ComboboxItem>
        </ComboboxViewport>
      </ComboboxContent>
    </ComboboxPortal>
  </ComboboxRoot>
</template>
