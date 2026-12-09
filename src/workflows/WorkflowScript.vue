<script setup lang="ts">
import { useResizeObserver } from "@vueuse/core";
import { computed, nextTick, ref, watch } from "vue";

import { CodeBlockToken, useHighlightedCode } from "@/components/ui/code-block";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { lineDiff } from "./workflow-revisions";

/**
 * The workflow's JS/TS script, edited in place: a numbered, Shiki-highlighted
 * layer sits behind the live textarea. Given `against`, each line added since
 * that version is marked, and a red bar sits where lines were removed.
 * `errorLines` marks 1-based line numbers reported by server validation.
 * The layer is aria-hidden: the textarea stays the only thing an operator or a
 * screen reader reaches.
 */
const props = defineProps<{ readonly?: boolean; against?: string | null; errorLines?: number[] }>();
const script = defineModel<string>({ required: true });

const highlighted = useHighlightedCode(
  () => script.value,
  () => "typescript",
);

const lines = computed(() => {
  const tokens = highlighted.value;
  const rawCount = script.value.split("\n").length;
  if (tokens.length >= rawCount) return tokens;
  return [...tokens, ...Array.from({ length: rawCount - tokens.length }, () => [])];
});

const errorSet = computed(() => new Set(props.errorLines ?? []));

// Per line of the current text: whether it is new since `against`, and how
// many of that version's lines were removed just before it.
const marks = computed(() => {
  const added: boolean[] = [];
  const removedBefore: number[] = [];
  if (props.against == null) return { added, removedBefore, removedAtEnd: 0 };
  let at = 0;
  let removed = 0;
  for (const line of lineDiff(props.against, script.value)) {
    if (line.kind === "del") {
      removed++;
      continue;
    }
    added[at] = line.kind === "add";
    removedBefore[at] = removed;
    removed = 0;
    at++;
  }
  return { added, removedBefore, removedAtEnd: removed };
});

// The layer never scrolls by itself, so it follows the textarea's scroll.
// Lines wrap at the editor's width; each wrapped line's gutter cell gets a
// continuation mark per extra row.
const top = ref(0);
const scrollbar = ref(0);
const rowEls = ref<HTMLElement[]>([]);
const wraps = ref<number[]>([]);
const box = ref<InstanceType<typeof Textarea> | null>(null);
const field = computed(() => (box.value?.$el as HTMLTextAreaElement | undefined) ?? null);

function measure(): void {
  const el = field.value;
  scrollbar.value = el ? el.offsetWidth - el.clientWidth : 0;
  wraps.value = rowEls.value.map((row) =>
    Math.max(1, Math.round(row.offsetHeight / (parseFloat(getComputedStyle(row).lineHeight) || 24))),
  );
}
useResizeObserver(field, measure);
watch(lines, () => nextTick(measure), { flush: "post" });
</script>

<template>
  <div class="relative flex min-h-0 flex-col overflow-hidden rounded-lg border border-input bg-background font-mono text-label leading-6 focus-within:border-ring focus-within:ring-3 focus-within:ring-ring">
    <div aria-hidden="true" class="pointer-events-none absolute inset-y-0 left-0 w-11 select-none border-r border-border bg-secondary/40" />
    <div aria-hidden="true" class="pointer-events-none absolute inset-0 overflow-hidden py-3" :style="{ paddingRight: `calc(0.75rem + ${scrollbar}px)` }">
      <div :style="`transform:translateY(${-top}px)`">
        <div
          v-for="(line, i) in lines"
          :key="i + 1"
          :class="cn('relative flex min-h-6', errorSet.has(i + 1) ? 'bg-danger/10' : marks.added[i] && 'bg-ok/10')"
        >
          <span v-if="marks.removedBefore[i]" class="absolute inset-x-0 -top-px h-0.5 bg-danger" />
          <div
            :class="
              cn(
                'w-11 shrink-0 select-none pr-2 text-right tabular-nums',
                errorSet.has(i + 1) ? 'text-danger font-medium' : marks.added[i] ? 'text-ok' : 'text-fg-subtle',
              )
            "
          >
            <div>{{ i + 1 }}</div>
            <div v-for="n in (wraps[i] ?? 1) - 1" :key="n">↳</div>
          </div>
          <div :ref="(el) => { if (el) rowEls[i] = el as HTMLElement }" class="max-w-[calc(var(--code-print-width)+0.75rem)] min-w-0 flex-1 self-start pl-3 break-words whitespace-pre-wrap">
            <CodeBlockToken v-for="(token, j) in line" :key="j" :token="token" /><template v-if="!line.length">&nbsp;</template>
          </div>
        </div>
        <span v-if="marks.removedAtEnd" class="block h-0.5 bg-danger" />
      </div>
    </div>
    <Textarea
      id="workflow-script"
      ref="box"
      v-model="script"
      aria-label="Workflow script"
      name="workflow-script"
      required
      :readonly="readonly"
      class="relative min-h-96 flex-1 resize-none rounded-none border-0 bg-transparent pt-3 pr-3 pb-[calc(0.75rem+var(--code-overscroll))] pl-14 text-label leading-6 break-words whitespace-pre-wrap text-transparent caret-foreground shadow-none md:text-label focus-visible:ring-0 dark:bg-transparent"
      spellcheck="false"
      wrap="soft"
      :style="{ maxWidth: `calc(3.5rem + var(--code-print-width) + 0.75rem + ${scrollbar}px)` }"
      @scroll="top = ($event.target as HTMLTextAreaElement).scrollTop"
    />
  </div>
</template>
