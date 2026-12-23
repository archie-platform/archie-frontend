<script setup lang="ts">
import { computed, ref } from "vue";
import { storeToRefs } from "pinia";

import PageHeader from "@/base/PageHeader.vue";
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
</script>

<template>
  <div>
    <PageHeader title="Controls" />
    <Tabs v-model="activeTab" class="space-y-4">
      <TabsList v-if="chatAvailable" variant="line">
        <TabsTrigger value="policies">Policies</TabsTrigger>
        <TabsTrigger value="chat-tools">Chat tools</TabsTrigger>
      </TabsList>
      <TabsContent value="policies" class="max-w-4xl space-y-4">
        <p class="text-caption text-fg-muted">
          Evaluation order: <span class="font-medium text-foreground">Hard rules → Guards → Change-request rules → Basic policy</span>
        </p>
        <PolicyText kind="hard-rules" title="Hard rules" />
        <PolicyText kind="change-request" title="Change-request rules" />
        <PolicyText kind="basic" title="Basic policy" />
      </TabsContent>
      <TabsContent v-if="chatAvailable" value="chat-tools">
        <ChatTools />
      </TabsContent>
    </Tabs>
  </div>
</template>
