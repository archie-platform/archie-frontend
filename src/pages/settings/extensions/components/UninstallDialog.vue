<script setup lang="ts">
import ActionError from "@/components/ui/action-error/ActionError.vue";
import { computed, watch } from "vue";

import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { useRead } from "@/lib/use-read";
import { useExtensionsStore, type CatalogueEntry } from "@/stores/extensions";
import { dependentsOf } from "../lib/dependents";

const props = defineProps<{ entry: CatalogueEntry | null }>();
const open = defineModel<boolean>("open", { required: true });

const store = useExtensionsStore();
const credentials = useRead(() => api.credentials());
watch(open, (value) => {
  if (value) void credentials.reload();
});

const target = computed(() => props.entry?.versions?.find((item) => item.version === props.entry?.default_version));
const dependents = computed(() => (props.entry ? dependentsOf(props.entry.name, store.extensions, credentials.data.value ?? []) : []));

async function uninstall(): Promise<void> {
  if (!props.entry) return;
  if (await store.remove(props.entry.name)) open.value = false;
}
</script>

<template>
  <AlertDialog :open="open" @update:open="(value) => (open = value)">
    <AlertDialogContent>
      <AlertDialogHeader>
        <AlertDialogTitle>Uninstall {{ entry?.display_name || entry?.name }} {{ target?.version ?? entry?.default_version }}?</AlertDialogTitle>
        <AlertDialogDescription>
          Removes version {{ target?.version ?? entry?.default_version }} (digest {{ target?.digest }}) and every instance installation of it.
        </AlertDialogDescription>
      </AlertDialogHeader>
      <div v-if="dependents.length" class="rounded-md border border-danger/40 p-3">
        <p class="text-caption font-medium text-danger" role="alert">Still referenced by these; remove them first:</p>
        <ul class="mt-1 font-mono text-caption text-fg-subtle">
          <li v-for="dependent in dependents" :key="`${dependent.kind}-${dependent.label}`">{{ dependent.kind }}: {{ dependent.label }}</li>
        </ul>
      </div>
      <ActionError v-if="store.actionError" :message="store.actionError" class="text-caption text-danger" />
      <AlertDialogFooter>
        <AlertDialogCancel>Cancel</AlertDialogCancel>
        <Button variant="destructive" :disabled="!!store.busy || dependents.length > 0" @click="uninstall">Uninstall</Button>
      </AlertDialogFooter>
    </AlertDialogContent>
  </AlertDialog>
</template>
