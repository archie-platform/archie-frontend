<script setup lang="ts" generic="Row">
import { computed, ref } from "vue";
import { RouterLink, useRouter } from "vue-router";
import { useLocalStorage } from "@vueuse/core";
import { ArrowDown, ArrowUp, ArrowUpDown, Columns3 } from "@lucide/vue";

import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
import { ContextMenu, ContextMenuContent, ContextMenuTrigger } from "@/components/ui/context-menu";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import type { DataTableColumn } from "./types";

/**
 * A table whose optional columns the operator chooses, remembered per browser
 * under `storageKey`. Cells render through `#cell-<id>` slots, given the row;
 * `#menu` fills a right-click menu with ContextMenuItems, `#actions` fills a
 * trailing cell and `#empty` replaces the body when there
 * are no rows. With `rowLink`, the whole row opens that route, so controls
 * inside a cell must stop their click and keydown events. With a `#detail`
 * slot and no `rowLink`, a row opens in place to show its detail beneath it.
 */
const props = defineProps<{
  columns: DataTableColumn<Row>[];
  rows: Row[];
  rowKey: (row: Row) => string;
  storageKey: string;
  rowLink?: (row: Row) => string;
  rowLabel?: (row: Row) => string;
  rowClass?: (row: Row) => string;
  /** Keeps the header in view inside a scrolling container. */
  stickyHeader?: boolean;
  /** The sort the table opens with, on a column that has one. */
  initialSort?: { id: string; desc: boolean };
}>();
const slots = defineSlots<Record<string, (props: { row: Row }) => unknown> & { empty?: () => unknown; actions?: (props: { row: Row }) => unknown; detail?: (props: { row: Row }) => unknown; menu?: (props: { row: Row }) => unknown }>();

const router = useRouter();
const chosen = useLocalStorage<string[]>(
  `archie.columns.${props.storageKey}`,
  props.columns.filter((c) => !c.fixed && !c.hidden).map((c) => c.id),
);
const shown = computed(() => props.columns.filter((c) => c.fixed || chosen.value.includes(c.id)));
const optional = computed(() => props.columns.filter((c) => !c.fixed));
const trailing = computed(() => optional.value.length > 0 || !!slots.actions);
function toggle(id: string, on: boolean): void {
  chosen.value = on ? [...chosen.value, id] : chosen.value.filter((c) => c !== id);
}

// Sorting covers the loaded rows only.
const sortBy = ref<{ id: string; desc: boolean } | null>(props.initialSort ?? null);
// The column a table opens sorted by only flips direction: its unsorted order
// is the order it was sorted from.
function cycleSort(id: string): void {
  const current = sortBy.value;
  if (current?.id !== id) sortBy.value = { id, desc: false };
  else if (!current.desc) sortBy.value = { id, desc: true };
  else sortBy.value = props.initialSort?.id === id ? { id, desc: false } : null;
}
const sorted = computed(() => {
  const key = sortBy.value && props.columns.find((c) => c.id === sortBy.value?.id)?.sort;
  if (!key) return props.rows;
  const sign = sortBy.value?.desc ? -1 : 1;
  return [...props.rows].sort((a, b) => {
    const x = key(a);
    const y = key(b);
    return sign * (typeof x === "number" && typeof y === "number" ? x - y : String(x).localeCompare(String(y)));
  });
});
const ariaSort = (id: string) => (sortBy.value?.id !== id ? "none" : sortBy.value.desc ? "descending" : "ascending");
const sortIcon = (id: string) => (sortBy.value?.id !== id ? ArrowUpDown : sortBy.value.desc ? ArrowDown : ArrowUp);

// A fixed layout: the first column takes what the others leave.
const grows = computed(() => (props.columns.some((c) => c.width === "auto") ? "auto" : props.columns[0]?.id));
const width = (column: DataTableColumn<Row>) =>
  column.width === "auto" || (!column.width && grows.value === column.id) ? undefined : { width: column.width ?? "10rem" };
// The table never squeezes the growing column below 8rem: it scrolls instead.
// Each breakpoint sums only the columns it still shows.
const rem = (column: DataTableColumn<Row>) => (column.width === "auto" || (!column.width && grows.value === column.id) ? 8 : parseFloat(column.width ?? "10"));
const minimum = (keep: (column: DataTableColumn<Row>) => boolean) =>
  `${shown.value.filter(keep).reduce((sum, c) => sum + rem(c), trailing.value ? 3 : 0)}rem`;
const minimums = computed(() => ({
  "--min-lg": minimum(() => true),
  "--min-md": minimum((c) => c.hide !== "md"),
  "--min-sm": minimum((c) => !c.hide),
}));
const hidden = (column: DataTableColumn<Row>) => (column.hide ? (column.hide === "sm" ? "max-sm:hidden" : "max-md:hidden") : undefined);

const expandable = computed(() => !props.rowLink && !!slots.detail);
const expanded = ref(new Set<string>());
function open(row: Row): void {
  if (props.rowLink) {
    void router.push(props.rowLink(row));
    return;
  }
  if (!expandable.value) return;
  const key = props.rowKey(row);
  const next = new Set(expanded.value);
  if (!next.delete(key)) next.add(key);
  expanded.value = next;
}
</script>

<template>
  <!-- A sticky header sticks to the page's scrolling frame, so the table
       must not be a scroll container of its own. -->
  <Table
    class="table-fixed min-w-(--min-lg) max-md:min-w-(--min-md) max-sm:min-w-(--min-sm)"
    :style="minimums"
    :container-class="cn('rounded-lg bg-card ring-1 ring-border', stickyHeader && 'overflow-visible')"
  >
    <colgroup>
      <col v-for="column in shown" :key="column.id" :class="hidden(column)" :style="width(column)" />
      <col v-if="trailing" class="w-12" />
    </colgroup>
    <TableHeader class="bg-muted" :class="stickyHeader && 'sticky top-0 z-10 shadow-[inset_0_-1px_0_var(--color-border)]'">
      <TableRow>
        <TableHead
          v-for="column in shown"
          :key="column.id"
          :class="cn('truncate', hidden(column), column.class)"
          :aria-sort="column.sort ? ariaSort(column.id) : undefined"
        >
          <Button v-if="column.sort" variant="ghost" size="sm" class="-ml-2.5" @click="cycleSort(column.id)">
            {{ column.label }}<component :is="sortIcon(column.id)" data-icon="inline-end" />
          </Button>
          <template v-else>{{ column.label }}</template>
        </TableHead>
        <TableHead v-if="trailing" class="text-right">
          <DropdownMenu v-if="optional.length">
            <DropdownMenuTrigger as-child>
              <Button variant="ghost" size="icon-sm" aria-label="Columns" title="Columns"><Columns3 /></Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end">
              <DropdownMenuCheckboxItem
                v-for="column in optional"
                :key="column.id"
                :model-value="chosen.includes(column.id)"
                @update:model-value="toggle(column.id, $event)"
                @select.prevent
              >{{ column.label }}</DropdownMenuCheckboxItem>
            </DropdownMenuContent>
          </DropdownMenu>
          <span v-else class="sr-only">Actions</span>
        </TableHead>
      </TableRow>
    </TableHeader>
    <TableBody>
      <TableRow v-if="!rows.length && slots.empty">
        <TableCell :colspan="shown.length + (trailing ? 1 : 0)"><slot name="empty" /></TableCell>
      </TableRow>
      <template v-for="row in sorted" :key="rowKey(row)">
        <ContextMenu>
        <ContextMenuTrigger as-child :disabled="!slots.menu">
        <TableRow
          :data-row-key="rowKey(row)"
          :tabindex="expandable ? 0 : undefined"
          :aria-expanded="expandable ? expanded.has(rowKey(row)) : undefined"
          :class="['align-middle', (rowLink || expandable) && 'cursor-pointer', rowClass?.(row)]"
          @click="open(row)"
          @keydown.enter.self.prevent="open(row)"
          @keydown.space.self.prevent="open(row)"
        >
          <TableCell v-for="(column, cellIndex) in shown" :key="column.id" :class="cn('overflow-hidden text-ellipsis', hidden(column), column.class)">
            <RouterLink
              v-if="cellIndex === 0 && rowLink"
              :to="rowLink(row)"
              :aria-label="rowLabel ? rowLabel(row) : undefined"
              class="block truncate rounded-sm focus-visible:outline-2 focus-visible:outline-ring"
              @click.stop
              ><slot :name="`cell-${column.id}`" :row="row"
            /></RouterLink>
            <slot v-else :name="`cell-${column.id}`" :row="row" />
          </TableCell>
          <TableCell v-if="trailing"><slot name="actions" :row="row" /></TableCell>
        </TableRow>
        </ContextMenuTrigger>
        <ContextMenuContent v-if="slots.menu" class="min-w-40"><slot name="menu" :row="row" /></ContextMenuContent>
        </ContextMenu>
        <TableRow v-if="expandable && expanded.has(rowKey(row))" class="hover:bg-transparent">
          <TableCell :colspan="shown.length + (trailing ? 1 : 0)" class="bg-muted/40 whitespace-normal">
            <slot name="detail" :row="row" />
          </TableCell>
        </TableRow>
      </template>
    </TableBody>
  </Table>
</template>
