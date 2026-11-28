<script setup lang="ts">
import { Section } from "@/components/ui/section";
import CapturesList from "@/pages/events/inspector/components/CapturesList.vue";

/** The captured events panel, with the note that qualifies everything inside
 * it: what an operator reads here has already been through redaction.
 *
 * The card grows with its rows, and the pane beside it is capped by this
 * card's height -- so the list is what an operator scrolls, never a nested box
 * inside a box. */
</script>

<template>
  <Section title="Recent captures" class="mb-0">
    <CapturesList />
  </Section>
</template>
