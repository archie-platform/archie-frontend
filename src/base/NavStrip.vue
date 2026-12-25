<script setup lang="ts">
import { computed } from "vue";
import { useRoute } from "vue-router";

import { currentNavPath, pathIsOrUnder } from "@/lib/nav";
import { cn } from "@/lib/utils";

/** A section's strip: the pages it holds, as links, with the page itself marked
 * current. Two shapes wear it -- the configuration sidebar's chips and the
 * underline the Events pages use. Both keep one row and scroll sideways rather
 * than wrapping: a wrapped strip puts the current page on a second line and
 * makes the reading order hard to follow. */
const props = withDefaults(
  defineProps<{
    label: string;
    items: { path: string; label: string }[];
    variant?: "chip" | "line";
  }>(),
  { variant: "chip" },
);

const route = useRoute();
const line = computed(() => props.variant === "line");
const current = computed(() =>
  currentNavPath(
    route.path,
    props.items.map((item) => item.path),
  ),
);

// A chip lights while the page is anywhere inside the section its link opens;
// a line only lights for the page itself, because its items are pages too.
// The line's underline rests on the strip's bottom border (the nav keeps pb-2
// so the underline stays inside the scroll box), which the wrapper below draws.
function linkClass(path: string): string {
  const here = line.value
    ? path === current.value
    : pathIsOrUnder(route.path, path);
  return cn(
    "relative flex h-8 shrink-0 items-center rounded-md px-3 text-label whitespace-nowrap text-fg-muted transition-colors hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring",
    line.value
      ? "justify-center font-medium after:absolute after:inset-x-0 after:-bottom-2 after:h-0.5 after:bg-ring after:opacity-0 after:transition-opacity"
      : "hover:bg-secondary",
    here &&
      (line.value
        ? "text-link after:opacity-100"
        : "bg-secondary font-medium text-foreground"),
  );
}
</script>

<template>
  <!-- The line variant's border lives on the wrapper, not the scrolling nav:
       the nav's scroll-fade mask would fade the border at both edges. -->
  <div :class="line && 'border-b border-border'">
    <nav
      :aria-label="props.label"
      :class="
        cn(
          '-mx-4 scroll-fade-x overflow-x-auto px-4 pb-2 [scrollbar-width:none]',
          !line && 'border-b',
        )
      "
    >
      <ul
        :class="
          cn(
            'flex flex-row items-center',
            line ? 'justify-start gap-x-1' : 'gap-1',
          )
        "
      >
        <li v-for="item in props.items" :key="item.path" class="contents">
          <RouterLink
            :to="item.path"
            :aria-current="item.path === current ? 'page' : undefined"
            :class="linkClass(item.path)"
          >
            {{ item.label }}
          </RouterLink>
        </li>
      </ul>
    </nav>
  </div>
</template>
