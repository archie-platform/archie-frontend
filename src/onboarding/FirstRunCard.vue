<script setup lang="ts">
import { computed, onMounted } from "vue";
import { RouterLink } from "vue-router";

import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { ReadError } from "@/components/ui/read-error";
import { Section } from "@/components/ui/section";
import { api } from "@/lib/api";
import { useRead } from "@/lib/use-read";
import { pendingProposals, pendingSteps, type OnboardingStep } from "./steps";

/** What an empty dashboard still needs before it can do useful work: a model,
 * an extension and a review of the starter proposals. Each step links to the
 * page that sets it up, and the card goes once nothing is left. */
const { data, error, reload } = useRead(async () => {
  const [models, extensions, firstRun] = await Promise.all([api.agentModels(), api.allExtensions(), api.firstRun()]);
  return { models, extensions, firstRun };
});
onMounted(reload);

const steps = computed<OnboardingStep[]>(() =>
  data.value ? pendingSteps(data.value.models, data.value.extensions, data.value.firstRun) : [],
);
const starters = computed(() => pendingProposals(data.value?.firstRun));

const COPY: Record<OnboardingStep, { title: (count: number) => string; action: string; to: string }> = {
  model: { title: () => "Connect a model", action: "Open models", to: "/settings/models" },
  extension: { title: () => "Install an extension", action: "Open marketplace", to: "/settings/extensions/marketplace" },
  proposals: { title: (count) => `Review ${count} drafted ${count === 1 ? "proposal" : "proposals"}`, action: "Open proposals", to: "/proposals" },
};
</script>

<template>
  <ReadError v-if="error" :message="error" retry-label="Retry" @retry="reload" />
  <Section v-else-if="data && steps.length" title="Get started">
    <ItemGroup>
      <Item v-for="step in steps" :key="step" as="li" variant="outline" size="xs">
        <ItemContent class="min-w-0">
          <ItemTitle>{{ COPY[step].title(starters) }}</ItemTitle>
          <ItemDescription v-if="step === 'model'">Chat and workflows need a model alias.</ItemDescription>
          <ItemDescription v-else-if="step === 'extension'">Connectors, secret engines and guards come from extensions.</ItemDescription>
          <ItemDescription v-else>Nothing in a drafted proposal runs until you approve it.</ItemDescription>
        </ItemContent>
        <ItemActions>
          <Button as-child variant="outline" size="sm">
            <RouterLink :to="COPY[step].to">{{ COPY[step].action }}</RouterLink>
          </Button>
        </ItemActions>
      </Item>
    </ItemGroup>
  </Section>
</template>
