<script setup lang="ts">
import { computed, ref } from "vue";

/**
 * An editable code surface: monospace text with a read-only line number gutter
 * that follows the text as it scrolls. Attributes such as aria-label, class and
 * readonly describe the textarea, which is the control; the wrapper carries the
 * border and the focus ring.
 */
defineOptions({ inheritAttrs: false });

const props = defineProps<{
  modelValue?: string;
  /** Spell checks the text: on for the plain-language rules, off for code. */
  spellcheck?: boolean;
}>();

const emit = defineEmits<{
  (e: "update:modelValue", value: string): void;
}>();

const numbers = computed(() => {
  const count = (props.modelValue ?? "").split("\n").length;
  return Array.from({ length: count }, (_, i) => i + 1).join("\n");
});

const gutter = ref<HTMLElement | null>(null);

// The gutter shows no scrollbar of its own: it takes the text's offset instead.
// shortcut: the gutter is a fixed width, so it clips past a thousand lines.
function follow(event: Event): void {
  if (gutter.value) gutter.value.scrollTop = (event.target as HTMLTextAreaElement).scrollTop;
}
</script>

<template>
  <div
    data-slot="code-textarea"
    class="border-input bg-card focus-within:border-ring focus-within:ring-ring relative overflow-hidden rounded-lg border transition-colors focus-within:ring-3"
  >
    <pre
      ref="gutter"
      aria-hidden="true"
      class="text-fg-subtle border-border bg-muted/40 absolute inset-y-0 left-0 w-10 overflow-hidden border-r px-2 py-2 text-right font-mono text-caption leading-5 tabular-nums select-none"
      >{{ numbers }}</pre
    >
    <textarea
      v-bind="$attrs"
      :value="modelValue"
      wrap="off"
      :spellcheck="props.spellcheck ?? false"
      class="block w-full resize-none bg-transparent py-2 pr-2.5 pl-12 font-mono text-label leading-5 text-foreground outline-none"
      @input="emit('update:modelValue', ($event.target as HTMLTextAreaElement).value)"
      @scroll="follow"
    />
  </div>
</template>
