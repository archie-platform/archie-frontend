<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";

import NavStrip from "@/base/NavStrip.vue";
import { hiddenPaths, orgNav } from "@/lib/nav";
import { cn } from "@/lib/utils";
import { useSessionStore } from "@/stores/session";
import SettingsSaveBar from "./SettingsSaveBar.vue";

/** The configuration frame shared by the Instance and Organisation areas: the
 * scope's sidebar and the one save bar. */
const props = withDefaults(defineProps<{ scope?: "instance" | "org" }>(), {
  scope: "instance",
});

const session = useSessionStore();
const items = computed(() => orgNav(hiddenPaths(session.sections)));
const route = useRoute();
const wide = computed(() => route.meta.wide === true);
</script>

<template>
  <div class="flex flex-col gap-4">
    <NavStrip
      v-if="props.scope === 'org'"
      id="config-sidebar"
      label="Organisation"
      variant="line"
      :items="items"
    />
    <!-- At least a screen tall, so the sticky save bar always rests at the
         viewport's bottom edge rather than under the last setting. -->
    <div
      :class="
        cn('flex min-h-screen w-full min-w-0 flex-1 flex-col', !wide && 'max-w-[80ch]')
      "
    >
      <!-- Room below the last setting, so it can be scrolled up to eye level. -->
      <div class="pb-[40vh]">
        <slot />
      </div>
      <SettingsSaveBar />
    </div>
  </div>
</template>
