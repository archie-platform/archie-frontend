<script setup lang="ts">
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Section } from "@/components/ui/section";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Spinner } from "@/components/ui/spinner";
import MappingActionError from "@/pages/events/mappings/components/MappingActionError.vue";
import MappingFieldsTable from "@/pages/events/mappings/components/MappingFieldsTable.vue";
import MappingForm from "@/pages/events/mappings/components/MappingForm.vue";
import PayloadTree from "@/pages/events/mappings/components/PayloadTree.vue";
import {
  actionError,
  addField,
  closeEditor,
  draft,
  editorOpen,
  runPreview,
  saveMapping,
  saving,
} from "@/pages/events/mappings/lib/state";

/**
 * One editing session, in an overlay: the mapping's own fields, the fields
 * bound to payload paths, and the example event they were bound from.
 *
 * The payload panel is the editor's primary control rather than a preview of
 * one: a field is bound by clicking a value that really is in a captured event,
 * so no JSON path is ever typed by hand.
 */
function onOpenChange(open: boolean) {
  if (!open) closeEditor();
}
</script>

<template>
  <Dialog :open="editorOpen" @update:open="onOpenChange">
    <DialogContent class="max-h-[85vh] overflow-y-auto sm:max-w-3xl">
      <DialogHeader>
        <DialogTitle>{{
          draft.id === null ? "New mapping" : "Edit mapping"
        }}</DialogTitle>
      </DialogHeader>

      <Section class="mb-0">
        <MappingForm />
      </Section>

      <Section title="Bound fields" class="mb-0">
        <MappingFieldsTable />
        <Button variant="outline" class="mt-4" @click="runPreview">Preview</Button>
      </Section>

      <Section title="Payload" class="mb-0">
          <Alert v-if="draft.payloadError" variant="destructive">
            <AlertDescription>{{ draft.payloadError }}</AlertDescription>
          </Alert>
          <PayloadTree
            v-else-if="draft.payload !== null"
            :value="draft.payload"
            @pick="addField"
          />
          <p v-else class="text-label text-fg-muted">No event selected.</p>
      </Section>

      <!-- Beside the buttons, not at the top: the dialog scrolls, and Save is
           clicked at the bottom, where a refusal must be seen. -->
      <MappingActionError v-if="actionError" :failure="actionError" />

      <DialogFooter>
        <Button variant="outline" @click="closeEditor">Cancel</Button>
        <Button :disabled="saving" @click="saveMapping">
          <Spinner v-if="saving" data-icon="inline-start" />{{ saving ? "Saving..." : "Save" }}
        </Button>
      </DialogFooter>
    </DialogContent>
  </Dialog>
</template>
