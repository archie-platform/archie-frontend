<script setup lang="ts">
import { Copy, ListChecks, Trash2 } from "@lucide/vue";
import { useRouter } from "vue-router";

import { DropdownMenuItem } from "@/components/ui/dropdown-menu";
import { MoreMenu } from "@/components/ui/more-menu";
import type { WorkflowInputSpec } from "@/lib/api";
import RunWorkflowButton from "./RunWorkflowButton.vue";

/** The run button and overflow menu for one workflow row. */
const props = defineProps<{
  id: string;
  name: string;
  inputs?: Record<string, WorkflowInputSpec>;
  published: boolean;
  enabled: boolean;
}>();
const emit = defineEmits<{ runs: []; duplicate: []; delete: [] }>();
const router = useRouter();
</script>

<template>
  <div class="flex items-center justify-end gap-1" @click.stop @keydown.stop>
    <RunWorkflowButton
      v-if="props.published"
      icon
      :workflow="id"
      :name="name"
      :inputs="inputs"
      :disabled="!enabled"
      disabled-reason="Disabled"
      @started="(runId) => router.push(`/runs/${runId}`)"
    />
    <MoreMenu :label="`${name} actions`">
      <DropdownMenuItem v-if="props.published" @select="emit('runs')"><ListChecks />Open runs</DropdownMenuItem>
      <DropdownMenuItem @select="emit('duplicate')"><Copy />Duplicate</DropdownMenuItem>
      <DropdownMenuItem variant="destructive" @select="emit('delete')"><Trash2 />{{ props.published ? "Delete" : "Discard" }}</DropdownMenuItem>
    </MoreMenu>
  </div>
</template>
