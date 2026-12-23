<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { RouterLink } from "vue-router";

import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { ReadError } from "@/components/ui/read-error";
import { Section } from "@/components/ui/section";
import { api } from "@/lib/api";
import { useRead } from "@/lib/use-read";
import { useAttentionStore } from "@/stores/attention";
import { pendingProposals, pendingSteps } from "./steps";

const DISMISSED_KEY = "archie.first-run.dismissed";
const dismissed = ref(false);
try {
  dismissed.value = localStorage.getItem(DISMISSED_KEY) === "1";
} catch {
  dismissed.value = false;
}
function dismiss(): void {
  dismissed.value = true;
  try {
    localStorage.setItem(DISMISSED_KEY, "1");
  } catch {
    // Keep dismissed for this session when storage is unavailable.
  }
}

const attention = useAttentionStore();

/** What an empty dashboard still needs before it can do useful work: the
 * server's unfinished setup steps, an installed extension and a review of the
 * starter proposals. Each row links to the page that sets it up, and the card
 * goes once nothing is left. */
const { data, error, reload } = useRead(async () => {
  const [health, extensions, firstRun] = await Promise.all([api.systemHealth(), api.allExtensions(), api.firstRun()]);
  return { health, extensions, firstRun };
});
onMounted(reload);

interface Row {
  key: string;
  title: string;
  detail: string;
  to: string;
}

const rows = computed<Row[]>(() => {
  if (!data.value || dismissed.value) return [];
  const setup: Row[] = (data.value.health.setup ?? [])
    .filter((step) => !step.done && step.path)
    .map((step) => ({
      key: `setup:${step.title}`,
      title: step.title,
      detail: step.detail ?? "",
      to: step.path ?? "",
    }));
  const starters = pendingProposals(data.value.firstRun);
  const local: Row[] = pendingSteps(data.value.extensions, data.value.firstRun)
    // Skip duplicate starter-proposal prompt when Needs attention already lists pending proposals.
    .filter((step) => !(step === "proposals" && attention.proposalsCount > 0))
    .map((step) =>
      step === "extension"
        ? {
            key: step,
            title: "Install an extension",
            detail: "",
            to: "/settings/extensions/marketplace",
          }
        : {
            key: step,
            title: `Review ${starters} drafted ${starters === 1 ? "proposal" : "proposals"}`,
            detail: "",
            to: "/proposals",
          },
    );
  return [...setup, ...local];
});
</script>

<template>
  <ReadError v-if="error && !dismissed" :message="error" retry-label="Retry" @retry="reload" />
  <Section v-else-if="rows.length" title="Get started" class="mb-0">
    <template #action>
      <Button variant="ghost" size="xs" class="text-fg-muted hover:text-foreground" @click="dismiss">Dismiss</Button>
    </template>
    <ItemGroup class="gap-0 divide-y divide-border">
      <Item v-for="row in rows" :key="row.key" as="li" size="xs" class="rounded-none border-0 px-0 py-2.5 transition-colors hover:bg-muted/40 first:pt-0 last:pb-0">
        <ItemContent class="min-w-0">
          <ItemTitle>{{ row.title }}</ItemTitle>
          <ItemDescription v-if="row.detail">{{ row.detail }}</ItemDescription>
        </ItemContent>
        <ItemActions>
          <Button as-child variant="outline" size="xs">
            <RouterLink :to="row.to" :aria-label="`Open: ${row.title}`">Open</RouterLink>
          </Button>
        </ItemActions>
      </Item>
    </ItemGroup>
  </Section>
</template>
