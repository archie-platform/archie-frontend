<script setup lang="ts">
import { computed, onMounted } from "vue";
import { RouterLink } from "vue-router";

import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { ReadError } from "@/components/ui/read-error";
import { Section } from "@/components/ui/section";
import { api } from "@/lib/api";
import { useRead } from "@/lib/use-read";
import { pendingProposals, pendingSteps } from "./steps";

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
  if (!data.value) return [];
  const setup: Row[] = (data.value.health.setup ?? [])
    .filter((step) => !step.done && step.path)
    .map((step) => ({
      key: `setup:${step.title}`,
      title: step.title,
      detail: step.detail ?? "",
      to: step.path ?? "",
    }));
  const starters = pendingProposals(data.value.firstRun);
  const local: Row[] = pendingSteps(data.value.extensions, data.value.firstRun).map((step) =>
    step === "extension"
      ? {
          key: step,
          title: "Install an extension",
          detail: "Connectors, secret engines and guards come from extensions.",
          to: "/settings/extensions/marketplace",
        }
      : {
          key: step,
          title: `Review ${starters} drafted ${starters === 1 ? "proposal" : "proposals"}`,
          detail: "Nothing in a drafted proposal runs until you approve it.",
          to: "/proposals",
        },
  );
  return [...setup, ...local];
});
</script>

<template>
  <ReadError v-if="error" :message="error" retry-label="Retry" @retry="reload" />
  <Section v-else-if="rows.length" title="Get started">
    <ItemGroup>
      <Item v-for="row in rows" :key="row.key" as="li" variant="outline" size="xs">
        <ItemContent class="min-w-0">
          <ItemTitle>{{ row.title }}</ItemTitle>
          <ItemDescription v-if="row.detail">{{ row.detail }}</ItemDescription>
        </ItemContent>
        <ItemActions>
          <Button as-child variant="outline" size="sm">
            <RouterLink :to="row.to" :aria-label="`Open: ${row.title}`">Open</RouterLink>
          </Button>
        </ItemActions>
      </Item>
    </ItemGroup>
  </Section>
</template>
