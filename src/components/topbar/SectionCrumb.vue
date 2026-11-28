<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";
import { ChevronDown } from "@lucide/vue";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { activeNavPath, navTree, type NavEntry } from "@/lib/nav";
import { navIcons } from "@/lib/nav-icons";
import { useAttentionStore } from "@/stores/attention";
import { useLiveResource } from "@/stores/session";
import { useHoverOpen } from "./hover-open";

const props = defineProps<{ hidden: string[]; link?: string }>();

const route = useRoute();
// The badge counts what waits on a person on every page, not only the dashboard.
const attention = useAttentionStore();
void attention.load();
useLiveResource("work", () => void attention.load(), 5000);
const links = computed(() =>
  navTree(props.hidden).flatMap((node): NavEntry[] => (node.kind === "link" ? [node.entry] : node.items)),
);
// Detail routes carry the primary destination they belong to in meta.navPath.
const activePath = computed(() => (typeof route.meta.navPath === "string" ? route.meta.navPath : activeNavPath(route.path)));
const current = computed(() => links.value.find((entry) => entry.path === activePath.value));

const hover = useHoverOpen();
</script>

<template>
  <DropdownMenu :open="hover.open.value" :modal="false" @update:open="hover.update">
    <!-- On a page inside the section the label is the way back to it, and the
         chevron keeps the section menu. -->
    <div v-if="link" class="flex items-center">
      <Button as-child variant="ghost" size="sm" class="px-2"><RouterLink :to="link">{{ current?.label ?? route.meta.label }}</RouterLink></Button>
      <DropdownMenuTrigger as-child>
        <Button variant="ghost" size="icon-sm" aria-label="Sections" @pointerenter="hover.enterTrigger" @pointerleave="hover.leaveTrigger"><ChevronDown class="size-4" aria-hidden="true" /></Button>
      </DropdownMenuTrigger>
    </div>
    <DropdownMenuTrigger v-else as-child>
      <Button variant="ghost" size="sm" class="gap-1 px-2" aria-label="Sections" @pointerenter="hover.enterTrigger" @pointerleave="hover.leaveTrigger">
        <span>{{ current?.label ?? route.meta.label ?? "Sections" }}</span>
        <Badge v-if="activePath !== '/' && attention.count" variant="warn" class="tabular-nums" :aria-label="`${attention.count} need attention`">{{ attention.count }}</Badge>
        <ChevronDown class="size-4" aria-hidden="true" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" class="min-w-48" @pointerenter="hover.enter" @pointerleave="hover.leave">
      <DropdownMenuItem v-for="entry in links" :key="entry.path" as-child :class="entry.path === activePath && 'bg-accent'">
        <RouterLink :to="entry.path" :aria-current="entry.path === activePath ? 'page' : undefined">
          <component :is="navIcons[entry.path]" v-if="navIcons[entry.path]" aria-hidden="true" />
          {{ entry.label }}
          <Badge v-if="entry.path === '/' && attention.count" variant="warn" class="ml-auto tabular-nums" :aria-label="`${attention.count} need attention`">{{ attention.count }}</Badge>
        </RouterLink>
      </DropdownMenuItem>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
