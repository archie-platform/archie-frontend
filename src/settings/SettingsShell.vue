<script setup lang="ts">
import { computed } from "vue";

import NavStrip from "@/base/NavStrip.vue";
import { hiddenPaths, orgNav, settingsNav } from "@/lib/nav";
import { useSessionStore } from "@/stores/session";
import SettingsSaveBar from "./SettingsSaveBar.vue";

/** The configuration frame shared by the Instance and Organisation areas: the
 * scope's sidebar and the one save bar. */
const props = withDefaults(defineProps<{ scope?: "instance" | "org" }>(), {
  scope: "instance",
});

const session = useSessionStore();
const items = computed(() =>
  props.scope === "org"
    ? orgNav(hiddenPaths(session.sections))
    : settingsNav(hiddenPaths(session.sections)),
);
</script>

<template>
  <div class="flex flex-col gap-4">
    <NavStrip
      id="config-sidebar"
      :label="props.scope === 'org' ? 'Organisation' : 'Instance'"
      :items="items"
    />
    <!-- At least a screen tall, so the sticky save bar always rests at the
         viewport's bottom edge rather than under the last setting. -->
    <div class="mx-auto flex min-h-screen w-full min-w-0 max-w-[80ch] flex-1 flex-col">
      <!-- Room below the last setting, so it can be scrolled up to eye level. -->
      <div class="pb-[40vh]">
        <slot />
      </div>
      <SettingsSaveBar />
    </div>
  </div>
</template>
