<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";
import { ChevronDown } from "@lucide/vue";
import { DropdownMenuPortal } from "reka-ui";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuGroup,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSub,
  DropdownMenuSubContent,
  DropdownMenuSubTrigger,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { Badge } from "@/components/ui/badge";
import { activeNavPath, currentNavPath, extensionsNav, instanceNav, navTree, settingsNav, type NavEntry } from "@/lib/nav";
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
// The menu mirrors the sidebar's tree: the same groups, in the same order,
// from the same nav definition.
const nodes = computed(() => navTree(props.hidden));
const settings = computed(() => settingsNav(props.hidden));
const currentSetting = computed(() => currentNavPath(route.path, settings.value.map((item) => item.path)));
// The Instance Configuration submenu groups the Extensions pages under their own label,
// the same grouping the sidebar accordion wears, both from the shared nav
// definition.
const instanceItems = computed(() => instanceNav(props.hidden));
const extensionItems = computed(() => extensionsNav(props.hidden));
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
        <ChevronDown class="size-4" aria-hidden="true" />
      </Button>
    </DropdownMenuTrigger>
    <DropdownMenuContent align="start" class="min-w-48" @pointerenter="hover.enter" @pointerleave="hover.leave">
      <template v-for="node in nodes" :key="node.kind === 'link' ? node.entry.path : node.label">
        <DropdownMenuLabel v-if="node.kind === 'group'">{{ node.label }}</DropdownMenuLabel>
        <template v-for="entry in node.kind === 'link' ? [node.entry] : node.items" :key="entry.path">
          <DropdownMenuSub v-if="entry.path === '/settings' && settings.length">
            <DropdownMenuSubTrigger :class="entry.path === activePath && 'bg-accent'">
              <component :is="navIcons[entry.path]" aria-hidden="true" />{{ entry.label }}
            </DropdownMenuSubTrigger>
            <DropdownMenuPortal>
              <DropdownMenuSubContent class="max-h-(--reka-dropdown-menu-content-available-height) min-w-52 overflow-y-auto" @pointerenter="hover.enter" @pointerleave="hover.leave">
                <DropdownMenuGroup>
                  <DropdownMenuItem v-for="item in instanceItems" :key="item.path" as-child :class="item.path === currentSetting && 'bg-accent font-medium'">
                    <RouterLink :to="item.path" :aria-current="item.path === currentSetting ? 'page' : undefined">{{ item.label }}</RouterLink>
                  </DropdownMenuItem>
                  <template v-if="extensionItems.length">
                    <DropdownMenuLabel>Extensions</DropdownMenuLabel>
                    <DropdownMenuItem v-for="item in extensionItems" :key="item.path" as-child :class="item.path === currentSetting && 'bg-accent font-medium'">
                      <RouterLink :to="item.path" :aria-current="item.path === currentSetting ? 'page' : undefined">{{ item.label }}</RouterLink>
                    </DropdownMenuItem>
                  </template>
                </DropdownMenuGroup>
              </DropdownMenuSubContent>
            </DropdownMenuPortal>
          </DropdownMenuSub>
          <DropdownMenuItem v-else as-child :class="entry.path === activePath && 'bg-accent'">
            <RouterLink :to="entry.path" :aria-current="entry.path === activePath ? 'page' : undefined">
              <component :is="navIcons[entry.path]" v-if="navIcons[entry.path]" aria-hidden="true" />
              {{ entry.label }}
              <Badge v-if="entry.path === '/proposals' && attention.proposalsCount > 0" variant="warn" class="ml-auto tabular-nums" :aria-label="`${attention.proposalsCount} pending`">{{ attention.proposalsCount }}</Badge>
            </RouterLink>
          </DropdownMenuItem>
        </template>
      </template>
    </DropdownMenuContent>
  </DropdownMenu>
</template>
