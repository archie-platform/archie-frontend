<script setup lang="ts">
import { Bell } from "@lucide/vue";
import { computed, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { RouterLink } from "vue-router";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { ReadError } from "@/components/ui/read-error";
import { Skeleton } from "@/components/ui/skeleton";
import { Timestamp } from "@/components/ui/timestamp";
import { error, loading, markSeen, messages, reload, startComposer, stopComposer, unread } from "./feed";

/** The composer channel's inbox: notifications and approval requests a run
 * sent, newest first, with a link to the run for each. */
const open = ref(false);

const KINDS: Record<string, string> = {
  notification: "Notification",
  approval_request: "Approval request",
  approval_answer: "Approval answer",
  change_request: "Change request",
  change_request_withdraw: "Change request withdrawn",
};
const kindLabel = (kind: string) => KINDS[kind] ?? kind;

const rows = computed(() => [...messages.value].reverse());

watch([open, messages], ([isOpen]) => {
  if (isOpen) markSeen();
});

onMounted(startComposer);
onBeforeUnmount(stopComposer);
</script>

<template>
  <Popover v-model:open="open">
    <PopoverTrigger as-child>
      <Button
        variant="ghost"
        size="icon"
        class="relative"
        :aria-label="unread ? `Notifications, ${unread} unread` : 'Notifications'"
      >
        <Bell class="size-4" aria-hidden="true" />
        <Badge
          v-if="unread"
          class="absolute -top-0.5 -right-1.5 h-4 min-w-4 px-1 text-caption tabular-nums"
          aria-hidden="true"
        >{{ unread }}</Badge>
      </Button>
    </PopoverTrigger>
    <PopoverContent align="end" class="w-80 p-0 sm:w-96">
      <div class="flex items-center justify-between gap-2 border-b border-border px-3 py-2">
        <span class="text-label font-medium">Notifications</span>
        <Button v-if="messages.length" variant="ghost" size="xs" :disabled="!unread" @click="markSeen">Mark all read</Button>
      </div>
      <div class="max-h-96 overflow-y-auto p-1">
        <div v-if="loading && !messages.length" class="flex flex-col gap-2 p-2">
          <Skeleton class="h-12 w-full" />
          <Skeleton class="h-12 w-full" />
        </div>
        <ReadError
          v-else-if="error && !messages.length"
          :message="error"
          retry-label="Retry"
          @retry="reload"
        />
        <Empty v-else-if="!messages.length">
          <EmptyHeader><EmptyTitle>No notifications</EmptyTitle></EmptyHeader>
        </Empty>
        <ItemGroup v-else>
          <Item
            v-for="message in rows"
            :key="message.seq"
            size="sm"
            class="items-start rounded-md"
          >
            <ItemContent class="min-w-0">
              <ItemTitle class="whitespace-normal">{{ message.title }}</ItemTitle>
              <p v-if="message.workflow_name" class="truncate font-mono text-caption text-fg-subtle">{{ message.workflow_name }}</p>
              <ItemDescription v-if="message.body" class="whitespace-pre-wrap break-words">{{ message.body }}</ItemDescription>
              <p class="flex flex-wrap items-center gap-x-1.5 gap-y-1 text-caption text-fg-muted">
                <Badge v-if="message.kind !== 'notification'" variant="outline">{{ kindLabel(message.kind) }}</Badge>
                <Timestamp :at="message.created_at" />
                <template v-if="message.expires_at"><span>· due</span><Timestamp :at="message.expires_at" /></template>
              </p>
            </ItemContent>
            <ItemActions v-if="message.run_id">
              <Button as-child variant="outline" size="xs">
                <RouterLink :to="`/runs/${message.run_id}`">View</RouterLink>
              </Button>
            </ItemActions>
          </Item>
        </ItemGroup>
      </div>
    </PopoverContent>
  </Popover>
</template>
