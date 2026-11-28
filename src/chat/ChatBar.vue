<script setup lang="ts">
import { Menu, SquarePen } from "@lucide/vue";
import { computed, ref } from "vue";

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import ChatSessionActions from "./ChatSessionActions.vue";
import ChatSessionList from "./ChatSessionList.vue";
import { sessionTitle } from "./session";
import { useEscapeLayer } from "./escape";
import { currentSession, newChat, sessions } from "./state";

/**
 * One row for everything that is not the conversation: the drawer of
 * conversations, which one is open, and icon controls on the right. The dock
 * fills the slots: `start` before the drawer button, `actions` before the more
 * menu, and `end` last.
 */
const drawer = ref(false);
useEscapeLayer(drawer);

const title = computed(() => {
  const open = sessions.value.find((s) => s.session_id === currentSession.value);
  return open ? sessionTitle(open) : "New chat";
});
</script>

<template>
  <div class="flex items-center gap-0.5 px-2 py-1.5">
    <slot name="start" />
    <Tooltip>
      <TooltipTrigger as-child>
        <Button
          variant="ghost"
          size="icon-sm"
          class="flex-none"
          aria-label="Conversations"
          :aria-expanded="drawer"
          @click="drawer = true"
        >
          <Menu />
        </Button>
      </TooltipTrigger>
      <TooltipContent>Conversations</TooltipContent>
    </Tooltip>
    <span class="min-w-0 flex-1 truncate px-1 text-label font-medium" :title="title">{{ title }}</span>
    <Tooltip>
      <TooltipTrigger as-child>
        <Button variant="ghost" size="icon-sm" class="flex-none" aria-label="New chat" @click="newChat">
          <SquarePen />
        </Button>
      </TooltipTrigger>
      <TooltipContent>New chat</TooltipContent>
    </Tooltip>
    <slot name="actions" />
    <ChatSessionActions />
    <slot name="end" />
    <ChatSessionList v-if="drawer" @close="drawer = false" />
  </div>
</template>
