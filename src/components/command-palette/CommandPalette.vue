<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from "vue";
import { useRouter } from "vue-router";
import { Search } from "@lucide/vue";

import { Button } from "@/components/ui/button";
import {
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { Kbd } from "@/components/ui/kbd";
import { api } from "@/lib/api";
import { errors } from "@/copy/errors";
import { navEntries } from "@/lib/nav";

/**
 * Jump to a page or a workflow by name. Opened from the top bar, with
 * Cmd/Ctrl+K, or with '/' when no field has focus. Workflows are read when the
 * palette opens, so it never shows a stale list for long.
 */
const props = defineProps<{ hidden: string[] }>();

const router = useRouter();
const open = ref(false);
let openedPath = router.currentRoute.value.path;
function onCloseAutoFocus(event: Event): void {
  if (router.currentRoute.value.path === openedPath) return;
  event.preventDefault();
  document.getElementById("main-content")?.focus({ preventScroll: true });
}

const pages = computed(() => navEntries(props.hidden));
const workflows = ref<{ id: string; name: string }[]>([]);
const shortcut = navigator.platform.startsWith("Mac") ? "⌘K" : "Ctrl K";
const showWorkflows = computed(() => !props.hidden.includes("/workflows"));

// A failed read shows as an error item with Retry in that group, not as a
// missing group: the pages still work either way.
const workflowsError = ref(false);
let entriesGeneration = 0;
async function loadEntries(): Promise<void> {
  const current = ++entriesGeneration;
  const workflowList = showWorkflows.value ? await api.workflowSummaries().catch(() => null) : [];
  if (current !== entriesGeneration) return;
  workflowsError.value = workflowList === null;
  workflows.value = (workflowList ?? []).map(({ id, name }) => ({ id, name }));
}

watch(open, (value) => {
  if (value) { openedPath = router.currentRoute.value.path; void loadEntries(); }
});

function go(path: string): void {
  open.value = false;
  void router.push(path);
}

function onGlobalKeydown(event: KeyboardEvent): void {
  if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === "k") {
    event.preventDefault();
    open.value = !open.value;
  }
}

onMounted(() => document.addEventListener("keydown", onGlobalKeydown));
onUnmounted(() => document.removeEventListener("keydown", onGlobalKeydown));
</script>

<template>
  <Button
    variant="outline"
    size="sm"
    class="text-fg-muted w-44 justify-start max-lg:w-auto"
    aria-label="Jump to"
    @click="open = true"
  >
    <Search data-icon="inline-start" />
    <span class="max-lg:hidden">Jump to</span>
    <Kbd class="ml-auto max-lg:hidden">{{ shortcut }}</Kbd>
  </Button>
  <CommandDialog @close-auto-focus="onCloseAutoFocus" v-model:open="open" title="Jump to" description="Find a page or a workflow.">
    <CommandInput placeholder="Find a page or a workflow" />
    <CommandList>
      <CommandEmpty>No matches.</CommandEmpty>
      <CommandGroup heading="Pages">
        <CommandItem
          v-for="entry in pages"
          :key="entry.path"
          :value="`page:${entry.path}`"
          @select="go(entry.path)"
        >
          {{ entry.label }}
        </CommandItem>
      </CommandGroup>
      <CommandGroup v-if="workflowsError" heading="Workflows">
        <CommandItem value="workflows-error" @select="loadEntries">{{ errors.components.commandPalette.workflows }}</CommandItem>
      </CommandGroup>
      <CommandGroup v-else-if="workflows.length" heading="Workflows">
        <CommandItem
          v-for="workflow in workflows"
          :key="workflow.id"
          :value="`workflow:${workflow.name}`"
          @select="go(`/workflows/${encodeURIComponent(workflow.id)}`)"
        >
          {{ workflow.name }}
        </CommandItem>
      </CommandGroup>
    </CommandList>
  </CommandDialog>
</template>
