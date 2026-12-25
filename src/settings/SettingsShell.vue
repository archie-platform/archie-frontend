<script setup lang="ts">
import SettingsSaveBar from "./SettingsSaveBar.vue";

/** The configuration frame shared by the Instance and Organisation areas: the
 * one save bar under a page that fills the shell's frame like every other
 * page. The section's own header and tab strip belong to the page (org.vue),
 * not to this layout. */
</script>

<template>
  <div class="flex min-h-screen w-full min-w-0 flex-1 flex-col">
    <!-- Room below the last setting, so it can be scrolled up to eye level. -->
    <div class="pb-[40vh]">
      <slot />
    </div>
    <SettingsSaveBar />
  </div>
</template>
