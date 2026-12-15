<script setup lang="ts">
import { breakpointsTailwind, useBreakpoints } from "@vueuse/core";
import { onBeforeUnmount, onMounted, ref } from "vue";
import Logo from "./Logo.vue";
import { Badge } from "@/components/ui/badge";
import { useAccountsStore } from "@/accounts/accounts";

const accounts = useAccountsStore();

// The name shows briefly on load, then folds to the mark until hovered or
// focused, so the topbar keeps its room for navigation. A phone has no hover,
// so there it never folds and the wordmark stays readable.
const hovered = ref(false);
const intro = ref(false);
const phone = useBreakpoints(breakpointsTailwind).smaller("sm");
let fold: ReturnType<typeof setTimeout> | undefined;

onMounted(() => {
  intro.value = true;
  fold = setTimeout(() => (intro.value = false), 3000);
});
onBeforeUnmount(() => clearTimeout(fold));
</script>

<template>
  <RouterLink
    to="/"
    class="flex items-center gap-2 rounded-md px-1 py-1 outline-none focus-visible:ring-[3px] focus-visible:ring-ring"
    @mouseenter="hovered = true"
    @mouseleave="hovered = false"
    @focus="hovered = true"
    @blur="hovered = false"
  >
    <!-- The instance badge has no room beside the operator controls at phone
         width; the brand name stays. -->
    <Logo :open="intro || hovered || phone" />
    <Badge v-if="accounts.instance" variant="info" class="max-w-28 truncate max-sm:hidden">{{ accounts.instance }}</Badge>
  </RouterLink>
</template>
