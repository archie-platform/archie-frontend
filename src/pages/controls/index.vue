<script setup lang="ts">
import { computed, ref } from "vue";
import { storeToRefs } from "pinia";

import PageHeader from "@/base/PageHeader.vue";
import { Badge } from "@/components/ui/badge";
import { Section } from "@/components/ui/section";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import ChatTools from "@/controls/ChatTools.vue";
import PolicyText from "@/controls/PolicyText.vue";
import { useSessionStore } from "@/stores/session";

definePage({
  name: "controls",
  // Legacy ?tab= links land on the dedicated sub-routes.
  beforeEnter: (to) => {
    const { tab, ...query } = to.query;
    if (tab === "guards") return { path: "/controls/guards", query, replace: true };
    if (tab === "action-types") return { path: "/controls/action-types", query, replace: true };
    return true;
  },
  meta: {
    label: "Controls",
    description: "Hard rules, change-request rules, the basic policy, guards and action types.",
    navPath: "/controls",
    section: "controls",
  },
});

const session = useSessionStore();
const { sections } = storeToRefs(session);
const chatAvailable = computed(() => sections.value?.chat !== false);
const activeTab = ref("policies");

// The chain every action is judged by, in the words the Controls pages use.
// The first two policy sets are Cedar; the basic policy is the plain language
// the policy guard's judge reads.
const EVALUATION_ORDER = [
  { name: "Hard rules", description: "Cedar policies evaluated first, before any guard runs." },
  { name: "Guards", description: "Installed checks that return a verdict on the action; an enforcing guard can refuse it." },
  { name: "Change-request rules", description: "Cedar policies that judge a proposed change before it is published." },
  { name: "Basic policy", description: "Plain-language rules the policy guard's judge reads, one rule per line." },
];
</script>

<template>
  <div>
    <PageHeader title="Controls" />
    <Tabs v-model="activeTab" class="space-y-4">
      <TabsList v-if="chatAvailable" variant="line">
        <TabsTrigger value="policies">Policies</TabsTrigger>
        <TabsTrigger value="chat-tools">Chat tools</TabsTrigger>
      </TabsList>
      <TabsContent value="policies">
        <div class="grid items-start gap-6 lg:grid-cols-[minmax(0,2fr)_minmax(280px,1fr)]">
          <div class="min-w-0">
            <PolicyText kind="hard-rules" title="Hard rules" />
            <PolicyText kind="change-request" title="Change-request rules" />
            <PolicyText kind="basic" title="Basic policy" />
          </div>
          <!-- The rail stays in view while the editors scroll, so the order the
               cards are judged in is always on screen beside them. -->
          <Section title="Evaluation order" class="mb-0 lg:sticky lg:top-20">
            <ol class="space-y-3">
              <li v-for="(stage, index) in EVALUATION_ORDER" :key="stage.name" class="flex items-start gap-3">
                <Badge variant="outline" class="mt-0.5 shrink-0 tabular-nums">{{ index + 1 }}</Badge>
                <div class="min-w-0">
                  <p class="text-label font-medium">{{ stage.name }}</p>
                  <p class="text-caption text-fg-muted">{{ stage.description }}</p>
                </div>
              </li>
            </ol>
          </Section>
        </div>
      </TabsContent>
      <TabsContent v-if="chatAvailable" value="chat-tools">
        <ChatTools />
      </TabsContent>
    </Tabs>
  </div>
</template>
