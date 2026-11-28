<script setup lang="ts">
import { computed } from "vue";

import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  MessageScroller,
  MessageScrollerContent,
  MessageScrollerItem,
  MessageScrollerProvider,
  MessageScrollerViewport,
} from "@/components/ui/message-scroller";
import { Skeleton } from "@/components/ui/skeleton";
import ChatAskCard from "./ChatAskCard.vue";
import ChatBubble from "./ChatBubble.vue";
import ChatEmptyState from "./ChatEmptyState.vue";
import ChatJumpButton from "./ChatJumpButton.vue";
import {
  currentSession,
  isLoadingSession,
  messages,
  selectSession,
  sendMessage,
  sessionError,
  streamingTurn,
} from "./state";

/**
 * The conversation: the messages so far and the turn still arriving.
 *
 * MessageScroller follows the tail and stops following as soon as the reader
 * scrolls up, so streamed tokens never pull them back down.
 */
const rows = computed(() => {
  const finished = messages.value.map((message, index) => ({
    id: message.message_id || `m${index}`,
    text: message.text,
    tools: message.tool_calls ?? [],
    assistant: message.from !== "web",
    error: !!message.error,
    approvals: message.approvals ?? [],
    live: false,
    reasoning: "",
    thinkingPending: false,
  }));
  const turn = streamingTurn.value;
  if (!turn) return finished;
  // The live turn takes the id the finished message will have, so the scroller
  // sees one row grow and settle instead of one row leaving and another arriving.
  return [
    ...finished,
    {
      id: `m${finished.length}`,
      text: turn.text || "…",
      tools: turn.tools,
      assistant: true,
      error: turn.isError,
      approvals: turn.approvals,
      live: true,
      reasoning: turn.reasoning,
      // Nothing said or reasoned yet: the turn may still be thinking.
      thinkingPending: !turn.text && !turn.reasoning,
    },
  ];
});
</script>

<template>
  <MessageScrollerProvider auto-scroll default-scroll-position="last-anchor">
    <MessageScroller class="min-h-0 flex-1">
      <MessageScrollerViewport>
        <MessageScrollerContent class="gap-4 p-4">
          <template v-if="isLoadingSession && !messages.length">
            <Skeleton class="h-14 w-3/5 self-end rounded-xl" />
            <Skeleton class="h-24 w-4/5 rounded-xl" />
            <Skeleton class="h-10 w-2/5 self-end rounded-xl" />
          </template>

          <div v-else-if="sessionError && !messages.length" class="flex flex-col items-center gap-3 p-4">
            <Alert variant="destructive" class="max-w-md"><AlertDescription>{{ sessionError }}</AlertDescription></Alert>
            <Button variant="outline" size="sm" @click="selectSession(currentSession)">Retry</Button>
          </div>

          <ChatEmptyState v-else-if="!rows.length" />

          <template v-else>
            <MessageScrollerItem
              v-for="row in rows"
              :key="row.id"
              :message-id="row.id"
              :scroll-anchor="!row.assistant"
            >
              <ChatBubble
                :text="row.text"
                :tools="row.tools"
                :assistant="row.assistant"
                :streaming="row.live"
                :reasoning="row.reasoning"
                :thinking-pending="row.thinkingPending"
                :error="row.error"
              >
                <ChatAskCard v-for="ask in row.approvals" :key="ask.id" :ask="ask" />
                <div v-if="row.live && streamingTurn?.isError" class="mt-2 flex flex-wrap items-center gap-2">
                  <Button
                    v-if="streamingTurn.retryText"
                    variant="outline"
                    size="sm"
                    @click="sendMessage({ retry: streamingTurn.retryText })"
                  >Retry</Button>
                  <Button
                    v-if="row.error && /agent model/i.test(row.text)"
                    as-child
                    variant="outline"
                    size="sm"
                  ><RouterLink to="/settings/models">Configure model</RouterLink></Button>
                </div>
              </ChatBubble>
            </MessageScrollerItem>
          </template>
        </MessageScrollerContent>
      </MessageScrollerViewport>

      <ChatJumpButton />
    </MessageScroller>
  </MessageScrollerProvider>
</template>
