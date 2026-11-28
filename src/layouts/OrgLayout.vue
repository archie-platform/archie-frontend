<script setup lang="ts">
import SettingsShell from "@/settings/SettingsShell.vue";
</script>

<template>
  <SettingsShell scope="org">
    <slot />
  </SettingsShell>
</template>
