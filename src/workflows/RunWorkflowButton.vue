<script setup lang="ts">
import { computed, ref, watch } from "vue";
import { FlaskConical, Play } from "@lucide/vue";

import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Spinner } from "@/components/ui/spinner";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { errors } from "@/copy/errors";
import { api, describeError } from "@/lib/api";
import { declaredSpecs } from "./workflow-edit";

const props = defineProps<{
  workflow: string;
  /** The document whose inputs the run is asked for. */
  yaml: string;
  /** Runs the draft as a test, in which nothing that changes something runs. */
  test?: boolean;
  disabled?: boolean;
  /** Why it is disabled, shown on the button. */
  disabledReason?: string;
  /** Called before a test run, which runs the saved draft. */
  prepare?: () => Promise<boolean>;
  /** Shows the button as an icon, for a list row. */
  icon?: boolean;
}>();
const emit = defineEmits<{ started: [runId: string] }>();
const open = defineModel<boolean>("open", { default: false });

const specs = computed(() => declaredSpecs(props.yaml, "inputs"));
const values = ref<Record<string, string | boolean>>({});
const busy = ref(false);
const failure = ref("");

watch(open, (now) => {
  if (!now) return;
  failure.value = "";
  values.value = Object.fromEntries(specs.value.map(([name, spec]) => [name, spec.type === "bool" ? false : spec.type === "object" ? "{}" : spec.type === "array" ? "[]" : ""]));
});

/** The typed value of an input, or why the text isn't one. */
function typed(name: string, type: string, text: string | boolean): unknown {
  if (type === "bool") return text === true;
  const raw = String(text).trim();
  if (type === "string") return raw;
  if (type === "number") {
    const number = Number(raw);
    if (!raw || Number.isNaN(number)) throw new Error(`${name} is a number`);
    return number;
  }
  try {
    return JSON.parse(raw);
  } catch {
    throw new Error(`${name} is not valid JSON`);
  }
}

async function start(): Promise<void> {
  busy.value = true;
  failure.value = "";
  try {
    const input: Record<string, unknown> = {};
    for (const [name, spec] of specs.value) {
      const text = values.value[name] ?? "";
      if (!spec.required && text === "") continue;
      input[name] = typed(name, spec.type ?? "any", text);
    }
    if (props.test && props.prepare && !(await props.prepare())) throw new Error("The draft couldn't be saved");
    const run = props.test ? await api.testWorkflowDraft(props.workflow, input) : await api.runWorkflow(props.workflow, input);
    open.value = false;
    emit("started", run.id);
  } catch (cause) {
    failure.value = describeError(cause, errors.common.unknown);
  } finally {
    busy.value = false;
  }
}

// A workflow that asks for nothing starts at once; one that does asks first.
async function click(): Promise<void> {
  if (specs.value.length) open.value = true;
  else await start();
}
</script>

<template>
  <span class="inline-flex flex-col items-end" @click.stop @keydown.stop>
    <Button
      type="button"
      :size="icon ? 'icon-sm' : 'sm'"
      :variant="icon ? 'ghost' : 'outline'"
      :aria-label="`${test ? 'Test' : 'Run'} ${workflow}`"
      :disabled="disabled || busy"
      :title="disabled ? disabledReason : test ? 'Runs this draft once; nothing that changes something runs' : `Run ${workflow}`"
      @click="click"
    >
      <Spinner v-if="busy && !open" data-icon="inline-start" />
      <component :is="test ? FlaskConical : Play" v-else :data-icon="icon ? undefined : 'inline-start'" />
      <span v-if="!icon">{{ test ? "Test" : "Run" }}</span>
    </Button>
    <p v-if="failure && !open" role="alert" class="mt-1 max-w-64 text-caption text-danger">{{ failure }}</p>
  </span>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-[560px]">
      <DialogHeader>
        <DialogTitle>{{ test ? "Test" : "Run" }} {{ workflow }}</DialogTitle>
      </DialogHeader>
      <form id="run-workflow" class="flex min-h-0 flex-col gap-3 overflow-y-auto" @submit.prevent="start">
        <div v-for="[name, spec] in specs" :key="name" class="space-y-1.5">
          <Label :for="`run-${name}`" class="flex items-center gap-2 text-caption font-medium text-fg-muted">
            <span class="font-mono">{{ name }}</span>
            <span class="text-fg-subtle">{{ spec.type ?? "any" }}{{ spec.required ? "" : ", optional" }}</span>
          </Label>
          <Switch v-if="spec.type === 'bool'" :id="`run-${name}`" :model-value="values[name] === true" @update:model-value="values[name] = $event" />
          <Textarea v-else-if="['object', 'array', 'any', undefined].includes(spec.type)" :id="`run-${name}`" v-model="values[name] as string" :rows="6" class="font-mono text-label" spellcheck="false" />
          <Input v-else :id="`run-${name}`" v-model="values[name] as string" :type="spec.type === 'number' ? 'number' : 'text'" :required="spec.required" />
        </div>
        <p v-if="failure" role="alert" class="text-caption text-danger">{{ failure }}</p>
      </form>
      <DialogFooter>
        <Button type="submit" form="run-workflow" :disabled="busy"><Spinner v-if="busy" data-icon="inline-start" />{{ test ? "Test" : "Run" }}</Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
