<script setup lang="ts">
import { Timestamp } from "@/components/ui/timestamp";
import UserReference from "@/org/UserReference.vue";

defineProps<{ at?: string; by?: string }>();
</script>

<template>
  <p v-if="at" class="text-caption text-fg-muted">
    Changed <Timestamp :at="at" /><template v-if="by"> by <UserReference :id="by" /></template>
  </p>
</template>
