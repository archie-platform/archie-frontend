<script setup lang="ts">
import { computed, ref } from "vue";
import { ChevronDown, Eye, Package, Search } from "@lucide/vue";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger } from "@/components/ui/dropdown-menu";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { InputGroup, InputGroupAddon, InputGroupInput } from "@/components/ui/input-group";
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import { useExtensionsStore, type CatalogueEntry } from "@/stores/extensions";
import { GROUPS } from "@/pages/settings/extensions/lib/groups";

/**
 * The catalogue, grouped by the group each extension belongs to. Installed
 * packages stay listed so the catalogue reads whole; they open their versions
 * when a newer one exists.
 */
const emit = defineEmits<{ install: [entry: CatalogueEntry]; versions: [name: string]; preview: [entry: CatalogueEntry]; uninstall: [entry: CatalogueEntry] }>();
const store = useExtensionsStore();

const query = ref("");
const groups = computed(() => {
  const q = query.value.trim().toLowerCase();
  const matching = store.catalogue.filter(
    (entry) => !q || entry.name.toLowerCase().includes(q) || entry.display_name.toLowerCase().includes(q) || entry.description.toLowerCase().includes(q),
  );
  const known = new Set(GROUPS.map((group) => group.id));
  const other = { id: "other", label: "Other", icon: Package };
  return [...GROUPS, other]
    .map((group) => ({
      ...group,
      entries: matching.filter((entry) => (group.id === "other" ? !known.has(entry.group) : entry.group === group.id)),
    }))
    .filter((group) => group.entries.length > 0);
});
</script>

<template>
  <div class="space-y-6">
    <InputGroup class="max-w-sm">
      <InputGroupAddon><Search /></InputGroupAddon>
      <InputGroupInput v-model="query" type="search" placeholder="Search extensions" aria-label="Search extensions" />
    </InputGroup>

    <section v-for="group in groups" :key="group.id" :aria-labelledby="`group-${group.id}`">
      <h2 :id="`group-${group.id}`" class="mb-2 flex items-center gap-2 text-label font-semibold">
        <component :is="group.icon" class="size-4 text-fg-subtle" aria-hidden="true" />
        {{ group.label }}
        <span class="font-normal text-fg-subtle">{{ group.entries.length }}</span>
      </h2>
      <ul class="grid gap-2 @3xl:grid-cols-2">
        <li v-for="entry in group.entries" :key="entry.name" class="flex">
          <Item variant="outline" class="h-full flex-wrap items-start bg-card sm:flex-nowrap">
            <ItemMedia class="mt-0.5 size-8 rounded-md bg-muted">
              <component :is="group.icon" class="size-4 text-fg-muted" aria-hidden="true" />
            </ItemMedia>
            <ItemContent class="min-w-0">
              <ItemTitle>
                {{ entry.display_name || entry.name }}
                <span class="font-mono text-caption font-normal text-fg-subtle">{{ entry.default_version || entry.latest }}</span>
              </ItemTitle>
              <ItemDescription class="text-caption" :title="entry.description">{{ entry.description }}</ItemDescription>
            </ItemContent>
            <ItemActions class="self-center">
              <Button
                variant="ghost"
                size="icon-sm"
                :aria-label="`Details for ${entry.display_name || entry.name}`"
                :title="`Details for ${entry.display_name || entry.name}`"
                @click="emit('preview', entry)"
              ><Eye /></Button>
              <DropdownMenu v-if="entry.installed">
                <DropdownMenuTrigger as-child>
                  <Button variant="outline" size="sm" class="w-28" :aria-label="`Installed actions for ${entry.display_name || entry.name}`">
                    <Badge variant="ok">Installed</Badge>
                    <ChevronDown aria-hidden="true" />
                  </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end">
                  <DropdownMenuItem v-if="entry.update_available" @select="emit('versions', entry.name)">Update to {{ entry.latest }}</DropdownMenuItem>
                  <DropdownMenuItem class="text-danger" @select="emit('uninstall', entry)">Uninstall…</DropdownMenuItem>
                </DropdownMenuContent>
              </DropdownMenu>
              <Button
                v-else
                variant="outline"
                size="sm"
                class="w-28"
                :disabled="!!store.busy"
                :aria-label="`Install ${entry.name}`"
                @click="emit('install', entry)"
                >Install</Button
              >
            </ItemActions>
          </Item>
        </li>
      </ul>
    </section>

    <p v-if="!store.catalogueLoaded && !store.catalogueError" class="py-6 text-center text-label text-fg-muted" role="status">Loading catalogue…</p>
    <Empty v-else-if="!groups.length" class="py-6">
      <EmptyHeader>
        <EmptyTitle>{{ store.catalogue.length ? "No extensions match" : "The catalogue is empty" }}</EmptyTitle>
      </EmptyHeader>
    </Empty>
  </div>
</template>
