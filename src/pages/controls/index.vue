<script setup lang="ts">
import { computed } from "vue";
import { storeToRefs } from "pinia";

import PageHeader from "@/base/PageHeader.vue";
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
</script>

<template>
  <div>
    <PageHeader title="Controls" />
    <PolicyText kind="hard-rules" title="Hard rules" />
    <PolicyText kind="change-request" title="Change-request rules" />
    <PolicyText kind="basic" title="Basic policy" />
    <ChatTools v-if="chatAvailable" />
  </div>
</template>
