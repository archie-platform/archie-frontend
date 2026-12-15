<script setup lang="ts">
import ActionError from "@/components/ui/action-error/ActionError.vue";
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
import { api, describeError, type WorkflowInputSpec } from "@/lib/api";

const props = defineProps<{
  workflow: string;
  /** The workflow's name, for the button, tooltip and dialog title. */
  name: string;
  /** Declared inputs from the published workflow specification. */
  inputs?: Record<string, WorkflowInputSpec>;
  /** True when the open script has unpublished edits not yet parsed by the server. */
  dirty?: boolean;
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

const specs = computed(() => Object.entries(props.inputs ?? {}));
const values = ref<Record<string, string | boolean>>({});
const rawJson = ref("{}");
const busy = ref(false);
const failure = ref("");

watch(open, (now) => {
  if (!now) return;
  failure.value = "";
  values.value = Object.fromEntries(
    specs.value.map(([name, spec]) => [
      name,
      spec.type === "bool" ? false : spec.type === "object" ? "{}" : spec.type === "array" ? "[]" : "",
    ]),
  );
  rawJson.value = "{}";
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

function parseRawInputs(): Record<string, unknown> {
  const trimmed = rawJson.value.trim();
  if (!trimmed) return {};
  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch {
    throw new Error("Inputs must be valid JSON");
  }
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error("Inputs must be a JSON object");
  }
  return parsed as Record<string, unknown>;
}

async function start(): Promise<void> {
  busy.value = true;
  failure.value = "";
  try {
    let input: Record<string, unknown> = {};
    if (props.dirty) {
      input = parseRawInputs();
    } else {
      for (const [name, spec] of specs.value) {
        const text = values.value[name] ?? "";
        if (!spec.required && text === "") continue;
        input[name] = typed(name, spec.type ?? "any", text);
      }
    }
    if (props.test && props.prepare && !(await props.prepare())) throw new Error("The draft couldn't be saved");
    const run = props.test
      ? await api.testWorkflowDraft(props.workflow, input)
      : await api.runWorkflow(props.workflow, input);
    open.value = false;
    emit("started", run.id);
  } catch (cause) {
    failure.value = describeError(cause, errors.common.unknown);
  } finally {
    busy.value = false;
  }
}

// A published workflow that asks for nothing starts at once; one that declares
// inputs or has an unparsed draft opens the dialog.
async function click(): Promise<void> {
  if (specs.value.length || props.dirty) open.value = true;
  else await start();
}
</script>

<template>
  <span class="inline-flex flex-col items-end" @click.stop @keydown.stop>
    <Button
      type="button"
      :size="icon ? 'icon-sm' : 'sm'"
      :variant="icon ? 'ghost' : 'outline'"
      :aria-label="`${test ? 'Test' : 'Run'} ${name}`"
      :disabled="disabled || busy"
      :title="disabled ? disabledReason : test ? 'Test run; steps that change something do not run' : `Run ${name}`"
      @click="click"
    >
      <Spinner v-if="busy && !open" data-icon="inline-start" />
      <component :is="test ? FlaskConical : Play" v-else :data-icon="icon ? undefined : 'inline-start'" />
      <span v-if="!icon">{{ test ? "Test" : "Run" }}</span>
    </Button>
    <ActionError v-if="failure && !open" :message="failure" class="mt-1 max-w-64 text-caption text-danger" />
  </span>
  <Dialog v-model:open="open">
    <DialogContent class="sm:max-w-[560px]">
      <DialogHeader>
        <DialogTitle>{{ test ? "Test" : "Run" }} {{ name }}</DialogTitle>
      </DialogHeader>
      <form id="run-workflow" class="flex min-h-0 flex-col gap-3 overflow-y-auto" @submit.prevent="start">
        <div v-if="dirty" class="space-y-1.5">
          <Label for="run-raw-inputs" class="text-caption font-medium text-fg-muted">Inputs (JSON)</Label>
          <Textarea id="run-raw-inputs" v-model="rawJson" :rows="6" class="font-mono text-label" spellcheck="false" />
        </div>
        <template v-else>
          <div v-for="[name, spec] in specs" :key="name" class="space-y-1.5">
            <Label :for="`run-${name}`" class="flex items-center gap-2 text-caption font-medium text-fg-muted">
              <span class="font-mono">{{ name }}</span>
              <span class="text-fg-subtle">{{ spec.type ?? "any" }}{{ spec.required ? "" : ", optional" }}</span>
            </Label>
            <Switch
              v-if="spec.type === 'bool'"
              :id="`run-${name}`"
              :model-value="values[name] === true"
              @update:model-value="values[name] = $event"
            />
            <Textarea
              v-else-if="['object', 'array', 'any', undefined].includes(spec.type)"
              :id="`run-${name}`"
              v-model="values[name] as string"
              :rows="6"
              class="font-mono text-label"
              spellcheck="false"
            />
            <Input
              v-else
              :id="`run-${name}`"
              v-model="values[name] as string"
              :type="spec.type === 'number' ? 'number' : 'text'"
              :required="spec.required"
            />
          </div>
        </template>
        <ActionError v-if="failure" :message="failure" class="text-caption text-danger" />
      </form>
      <DialogFooter>
        <Button type="submit" form="run-workflow" :disabled="busy">
          <Spinner v-if="busy" data-icon="inline-start" />{{ test ? "Test" : "Run" }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
