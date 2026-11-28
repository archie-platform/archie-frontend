<script setup lang="ts">
definePage({
  name: "events-mappings",
  meta: {
    label: "Mappings",
    description: "Field mappings that name an event's fields.",
    navPath: "/events",
    section: "mappings",
  },
});

import { Plus } from "@lucide/vue";
import { onMounted } from "vue";

import { Button } from "@/components/ui/button";
import { Section } from "@/components/ui/section";
import MappingActionError from "@/pages/events/mappings/components/MappingActionError.vue";
import MappingDeleteDialog from "@/pages/events/mappings/components/MappingDeleteDialog.vue";
import MappingEditorDialog from "@/pages/events/mappings/components/MappingEditorDialog.vue";
import MappingsTable from "@/pages/events/mappings/components/MappingsTable.vue";
import { actionError, loadMappings, startCreate } from "@/pages/events/mappings/lib/state";

/**
 * Payload field mapping: bind named fields to JSON paths inside a real captured
 * event, preview the resolution before saving, and manage saved mappings. See
 * docs/prds/payload-field-mapping.md. Binding a mapping to a workflow happens
 * on the Bindings tab.
 *
 * Composes the list and the two overlays; it holds no state of its own.
 */
onMounted(loadMappings);
</script>

<template>
  <div>
    <Section>
      <template #action>
        <div class="flex flex-wrap items-center justify-end gap-2">
          <Button as-child size="sm" variant="outline"><RouterLink to="/workflows">Workflows</RouterLink></Button>
          <Button size="sm" @click="startCreate"><Plus data-icon="inline-start" />New mapping</Button>
        </div>
      </template>

      <MappingActionError v-if="actionError" class="mb-4" :failure="actionError" />

      <MappingsTable />
    </Section>

    <MappingEditorDialog />
    <MappingDeleteDialog />
  </div>
</template>
