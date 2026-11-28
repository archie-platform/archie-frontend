<script setup lang="ts">
import { onBeforeUnmount, onMounted, ref } from "vue";
import Logo from "./Logo.vue";
import { Badge } from "@/components/ui/badge";
import { useAccountsStore } from "@/accounts/accounts";

const accounts = useAccountsStore();

// The name shows briefly on load, then folds to the mark until hovered or
// focused, so the topbar keeps its room for navigation.
const hovered = ref(false);
const intro = ref(false);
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
    <!-- At phone width the bar has no room for the name beside the operator
         controls, so the mark alone carries the brand there (the sheet header
         keeps the full logo). -->
    <Logo :open="intro || hovered" class="max-sm:[&>span:last-child]:hidden" />
    <Badge v-if="accounts.instance" variant="info" class="max-w-28 truncate">{{ accounts.instance }}</Badge>
  </RouterLink>
</template>
