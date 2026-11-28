<script setup lang="ts">
import { stageStatusMeta } from "@/tasks/stage-rail";
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { Handle, Position } from "@vue-flow/core";
import { CircleAlert, CircleCheck, CircleMinus, CircleX, EllipsisVertical, Flag, LoaderCircle, Play, Repeat, Settings2, SkipForward, Zap, CalendarClock } from "@lucide/vue";

import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { duration } from "@/lib/format";
import { useWorkflowsStore } from "@/stores/workflows";
import { stepIcon } from "./step-icons";
import { stepTitle, type StepNodeData } from "./workflow-graph";

export interface StepCardData extends StepNodeData {
  expanded?: boolean;
  editable?: boolean;
  problem?: string;
  onToggle?: () => void;
  onResize?: (height: number) => void;
  onRename?: (name: string) => void;
  onRemove?: () => void;
  /** Opens the canvas's step menu, the one right-click opens, at the card. */
  onMenu?: (event: MouseEvent) => void;
  /** The canvas menu's Rename asked this card to start renaming. */
  renameRequested?: boolean;
  onRenameDone?: () => void;
}

const props = defineProps<{ data: StepCardData }>();

const TRIGGER_KINDS = {
  event: { icon: Zap, label: "Event trigger" },
  schedule: { icon: CalendarClock, label: "Schedule" },
} as const;

const STATE_CLASSES: Record<string, string> = {
  ok: "border-ok/70",
  failed: "border-danger/80",
  interrupted: "border-warn/70",
  running: "border-info step-running",
  skipped: "border-dashed border-muted-foreground/60",
};

const MARK_CLASSES: Record<string, string> = {
  added: "border-ok ring-2 ring-ok/40",
  removed: "border-danger ring-2 ring-danger/40",
  changed: "border-warn ring-2 ring-warn/40",
};

const stateClass = computed(() => {
  if (props.data.mark) return MARK_CLASSES[props.data.mark];
  return STATE_CLASSES[props.data.run?.status ?? ""] ?? "border-border";
});

// The icon is drawn here; the words are the same ones the run panel uses.
const STATUS_ICONS = {
  ok: { icon: CircleCheck, class: "text-ok" },
  failed: { icon: CircleX, class: "text-danger" },
  interrupted: { icon: CircleAlert, class: "text-warn" },
  running: { icon: LoaderCircle, class: "text-info animate-spin motion-reduce:animate-none" },
  skipped: { icon: CircleMinus, class: "text-fg-subtle" },
} as const;
const status = computed(() => {
  const run = props.data.run?.status;
  if (run) {
    const look = STATUS_ICONS[run as keyof typeof STATUS_ICONS];
    return look ? { ...look, label: stageStatusMeta(run).label } : null;
  }
  if (props.data.problem) return { icon: CircleAlert, class: "text-danger", label: props.data.problem };
  return null;
});

const workflows = useWorkflowsStore();
const badge = computed(() => {
  if (props.data.kind === "start") return { icon: Play, label: "Trigger" };
  if (props.data.kind === "workflow") return { icon: Settings2, label: "Workflow" };
  return { icon: stepIcon(props.data.type), label: stepTitle(props.data.type, workflows.stepTypes) };
});
const number = computed(() => (props.data.step ? `${Number(props.data.step)}.` : ""));



const card = ref<HTMLElement | null>(null);
let observer: ResizeObserver | undefined;
onMounted(() => {
  observer = new ResizeObserver(() => props.data.onResize?.(card.value?.offsetHeight ?? 0));
  if (card.value) observer.observe(card.value);
});
onBeforeUnmount(() => observer?.disconnect());

const renaming = ref(false);
const nameInput = ref<InstanceType<typeof Input> | null>(null);
watch(() => props.data.renameRequested, (requested) => {
  if (requested) void rename();
});
async function rename(): Promise<void> {
  renaming.value = true;
  await nextTick();
  ((nameInput.value?.$el as HTMLInputElement | undefined) ?? null)?.select();
}
function commitRename(event: Event): void {
  if (!renaming.value) return;
  renaming.value = false;
  props.data.onRenameDone?.();
  // A step id is a stable identifier that template references name, so a
  // typed title becomes lowercase words joined by hyphens.
  const name = (event.target as HTMLInputElement).value
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^[^a-z]+|-+$/g, "");
  // Nothing usable typed keeps the current id rather than dropping it.
  if (name && name !== (props.data.name ?? "")) props.data.onRename?.(name);
}
</script>

<template>
  <div
    ref="card"
    class="relative rounded-lg border bg-card text-left shadow-sm transition-[width,box-shadow] duration-200"
    :class="[stateClass, data.expanded ? 'w-[26rem] shadow-lg ring-2 ring-ring' : 'w-60 hover:border-muted-foreground', data.onToggle && 'cursor-pointer']"
  >
    <Handle v-if="data.kind !== 'workflow'" type="target" :position="Position.Top" />
    <Handle id="data-in" type="target" :position="Position.Right" class="!opacity-0" />
    <!-- The header is a real button when the step can toggle, so Tab, Enter
         and Space open it. While renaming it stays a div, keeping the rename
         input valid HTML (no interactive content inside a button). -->
    <component
      :is="data.onToggle && !renaming ? 'button' : 'div'"
      :type="data.onToggle && !renaming ? 'button' : undefined"
      class="nodrag nopan block w-full px-3 py-2.5 text-left"
      :class="data.onToggle && !renaming && 'cursor-pointer'"
      :aria-expanded="data.onToggle ? String(!!data.expanded) : undefined"
      @click="data.onToggle?.()"
    >
      <div class="flex items-center gap-1.5">
        <span class="flex min-w-0 items-center gap-1 text-caption text-fg-muted">
          <component :is="badge.icon" class="size-3.5 shrink-0 text-link" :aria-label="badge.label" /><span v-if="badge.label !== data.title" class="truncate" :title="badge.label">{{ badge.label }}</span>
        </span>
        <span v-if="data.run?.duration_ms !== undefined" class="ml-auto font-mono text-caption text-fg-subtle">{{ duration(data.run.duration_ms) }}</span>
        <component :is="status.icon" v-if="status" class="size-4 shrink-0" :class="[status.class, data.run?.duration_ms === undefined && 'ml-auto']" :aria-label="status.label" :title="data.run?.error || status.label" />
        <span v-else class="ml-auto" />
        <span v-if="data.editable && data.kind === 'step'" class="-mr-1.5 w-6 shrink-0" aria-hidden="true" />
      </div>
      <div class="mt-1.5 flex min-w-0 items-baseline gap-1 text-label font-medium">
        <span v-if="number" class="shrink-0">{{ number }}</span>
        <Input
          v-if="renaming"
          ref="nameInput"
          :model-value="data.name ?? ''"
          class="nodrag nopan h-6 px-1 text-label"
          aria-label="Step id"
          :placeholder="stepTitle(data.type, workflows.stepTypes)"
          @click.stop
          @keydown.enter.prevent="commitRename"
          @keydown.esc="renaming = false; data.onRenameDone?.()"
          @blur="commitRename"
        />
        <span v-else class="truncate" :title="data.title">{{ data.title }}</span>
      </div>
      <div v-if="data.mark" class="text-caption font-medium" :class="{ 'text-ok': data.mark === 'added', 'text-danger': data.mark === 'removed', 'text-warn': data.mark === 'changed' }">{{ data.mark === "added" ? "Added" : data.mark === "removed" ? "Removed" : "Changed" }}</div>
      <template v-if="!data.expanded">
        <ul v-if="data.kind === 'start' && data.triggers?.length" class="mt-1 space-y-0.5">
          <li v-for="trigger in data.triggers" :key="trigger.kind + trigger.label" class="flex min-w-0 items-center gap-1 text-caption text-fg-muted" :title="[TRIGGER_KINDS[trigger.kind].label, trigger.detail].filter(Boolean).join(': ')">
            <component :is="TRIGGER_KINDS[trigger.kind].icon" class="size-3 shrink-0" :aria-label="TRIGGER_KINDS[trigger.kind].label" />
            <span class="truncate" :title="trigger.label">{{ trigger.label }}</span>
          </li>
        </ul>
        <div v-else-if="data.kind === 'start'" class="mt-0.5 text-caption text-fg-muted">Manual runs only</div>
        <div v-else-if="data.summary || data.detail" class="mt-0.5 truncate text-caption text-fg-muted" :title="[data.detail, data.summary].filter(Boolean).join('\n')">{{ data.summary || data.detail }}</div>
        <div v-if="data.when || data.retry || data.continues" class="mt-1 flex flex-wrap gap-1 text-caption">
          <span v-if="data.when" class="flex max-w-full min-w-0 items-center gap-0.5 rounded bg-secondary px-1 font-mono" :title="`Runs only when ${data.when}`">
            <Flag class="size-3 shrink-0" aria-hidden="true" /><span class="truncate">{{ data.when }}</span>
          </span>
          <span v-if="data.retry" class="flex items-center gap-0.5 rounded bg-secondary px-1" :title="`Up to ${data.retry} attempts`">
            <Repeat class="size-3" aria-hidden="true" />×{{ data.retry }}
          </span>
          <span v-if="data.continues" class="flex items-center gap-0.5 rounded bg-secondary px-1" title="Continues on failure">
            <SkipForward class="size-3" aria-hidden="true" />continues</span>
        </div>
        <p v-if="data.run?.error" class="mt-1 line-clamp-2 text-caption text-danger" :title="data.run.error">{{ data.run.error }}</p>
      </template>
    </component>
    <Button v-if="data.editable && data.kind === 'step' && data.onMenu" variant="ghost" size="icon-xs" class="nodrag nopan absolute top-2.5 right-1.5" aria-label="Step actions" aria-haspopup="menu" @click.stop="data.onMenu($event)"><EllipsisVertical /></Button>
    <Transition enter-from-class="opacity-0 -translate-y-1" enter-active-class="transition duration-200" leave-to-class="opacity-0" leave-active-class="transition duration-100">
      <div v-if="data.expanded" class="nodrag nopan nowheel cursor-auto border-t border-border" @click.stop>
        <slot />
      </div>
    </Transition>
    <Handle type="source" :position="Position.Bottom" />
    <Handle id="data-out" type="source" :position="Position.Right" class="!opacity-0" />
    <Handle v-if="data.type === 'switch'" id="otherwise" type="source" :position="Position.Right" class="!opacity-0" />
  </div>
</template>
