<script setup lang="ts">
import { computed } from "vue";

import { Badge } from "@/components/ui/badge";
import { Card, CardAction, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import type { CatalogueEntry } from "@/lib/api";
import { authorityCards } from "@/pages/settings/extensions/lib/authority";

const props = defineProps<{ entry: CatalogueEntry; version: string }>();

const selected = computed(() => props.entry.versions?.find((item) => item.version === props.version));
const cards = computed(() => (selected.value ? authorityCards(selected.value) : []));
</script>

<template>
  <ul class="space-y-3">
    <li v-for="card in cards" :key="card.id">
      <Card size="sm">
        <CardHeader>
          <CardTitle>{{ card.title }}</CardTitle>
          <CardAction>
            <Badge v-if="card.changed" variant="warn">Changed in {{ version }}</Badge>
            <Badge v-else variant="outline">Unchanged</Badge>
          </CardAction>
        </CardHeader>
        <CardContent class="space-y-1">
          <p v-if="card.values.length" class="font-mono text-label [overflow-wrap:anywhere]">{{ card.values.join(", ") }}</p>
          <p v-else class="text-label">Unrestricted</p>
          <p class="text-caption text-fg-muted">{{ card.effect }}</p>
        </CardContent>
      </Card>
    </li>
  </ul>
</template>
