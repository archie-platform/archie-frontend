<script setup lang="ts">
import { Clock, Pencil, X } from "@lucide/vue";
import {
  createTokenInputController,
  TokenInput,
  TokenInputEditor,
  TokenInputToken,
  TokenInputTokenRemove,
  type TokenInputValue,
} from "@ui-sdk/vue/token-input";
import {
  type TriggerDefinition,
  type TriggerMenuDataItem,
  TriggerMenu,
  TriggerMenuContent,
  TriggerMenuEmpty,
  TriggerMenuItem,
  TriggerMenuList,
} from "@ui-sdk/vue/trigger-menu";
import { nextTick, onMounted, watch } from "vue";

import { Button } from "@/components/ui/button";
import { Tooltip, TooltipContent, TooltipTrigger } from "@/components/ui/tooltip";
import { api, type WorkflowSummary } from "@/lib/api";
import { cn } from "@/lib/utils";
import ChatSuggestions from "./ChatSuggestions.vue";
import { serializePromptValue } from "./prompt-tokens";
import {
  clearPageTag,
  composerText,
  editQueued,
  isSending,
  messages,
  pageTag,
  placeholderHint,
  queuedMessages,
  removeQueued,
  sendMessage,
  stopTurn,
} from "./state";

defineProps<{ flat?: boolean }>();

const prompt = createTokenInputController();

function focus(): void {
  prompt.focus({ at: "end" });
}

// The composer takes focus back when a turn ends.
watch(isSending, (sending, wasSending) => {
  if (wasSending && !sending) void nextTick(focus);
});

let syncingFromInput = false;

function onValueChange(value: TokenInputValue): void {
  syncingFromInput = true;
  composerText.value = serializePromptValue(value);
  syncingFromInput = false;
}

function syncControllerFromText(text: string): void {
  if (syncingFromInput) return;
  if (serializePromptValue(prompt.getValue()) === text) return;
  if (!text) {
    prompt.clear();
  } else {
    prompt.setValue([text]);
  }
}

onMounted(() => {
  if (composerText.value) syncControllerFromText(composerText.value);
});

watch(composerText, syncControllerFromText);

function submit(): void {
  if (composerText.value.trim()) void sendMessage();
}

type MenuEntry = TriggerMenuDataItem & { detail?: string };

async function searchWorkflows(query: string): Promise<MenuEntry[]> {
  const list = await api.workflowSummaries();
  const q = query.trim().toLowerCase();
  return list
    .filter((workflow: WorkflowSummary) => `${workflow.name} ${workflow.id}`.toLowerCase().includes(q))
    .slice(0, 8)
    .map((workflow: WorkflowSummary) => ({
      value: workflow.id,
      label: workflow.name,
      keywords: [workflow.id],
      detail: workflow.enabled ? "enabled" : "disabled",
    }));
}

const triggers: TriggerDefinition[] = [{ char: "@", type: "workflow", items: searchWorkflows }];
</script>

<template>
  <div :class="flat ? 'p-2' : 'border-t p-3'">
    <ul v-if="queuedMessages.length" aria-label="Queued messages" class="mb-2 flex flex-col gap-1">
      <li
        v-for="(queued, index) in queuedMessages"
        :key="index"
        class="flex items-center gap-1 rounded-md border border-dashed border-border px-2 py-1 text-label text-fg-muted"
      >
        <Clock class="size-3.5 flex-none" aria-hidden="true" />
        <span class="min-w-0 flex-1 truncate">{{ queued }}</span>
        <Tooltip>
          <TooltipTrigger as-child>
            <Button variant="ghost" size="icon" class="size-7" aria-label="Edit queued message" @click="editQueued(index)"
              ><Pencil
            /></Button>
          </TooltipTrigger>
          <TooltipContent>Edit</TooltipContent>
        </Tooltip>
        <Tooltip>
          <TooltipTrigger as-child>
            <Button variant="ghost" size="icon" class="size-7" aria-label="Remove queued message" @click="removeQueued(index)"
              ><X
            /></Button>
          </TooltipTrigger>
          <TooltipContent>Remove</TooltipContent>
        </Tooltip>
      </li>
    </ul>
    <div
      v-if="!flat && pageTag"
      class="mb-2 flex w-fit max-w-full items-center gap-1 rounded-md border border-border bg-muted px-2 py-0.5 text-label"
    >
      <span class="truncate">{{ pageTag.label }}</span>
      <Button variant="ghost" size="icon" class="size-5" aria-label="Remove page context" @click="clearPageTag"
        ><X
      /></Button>
    </div>
    <ChatSuggestions v-if="!flat && messages.length" />
    <TokenInput :controller="prompt" submit-shortcut="enter" @value-change="onValueChange" @submit="submit">
      <div
        :class="
          cn(
            'relative flex gap-2 rounded-xl border transition-colors duration-200',
            flat ? 'items-center border-transparent px-2 py-1.5' : 'items-end border-border-strong bg-muted px-3 py-2.5',
          )
        "
      >
        <div v-if="$slots.start" :class="cn('flex flex-none items-center', !flat && 'mb-1.5')">
          <slot name="start" />
        </div>

        <TokenInputEditor
          aria-label="Message Archie"
          :placeholder="placeholderHint || 'Message Archie (@ workflow)'"
          :class="
            cn(
              'max-h-40 min-w-0 flex-1 overflow-y-auto bg-transparent text-label pointer-coarse:text-base outline-none',
              flat ? 'min-h-10 py-2.5 text-base leading-5' : 'min-h-11 py-1 leading-6',
            )
          "
        />

        <div :class="cn('flex flex-none items-center gap-2', !flat && 'mb-1.5')">
          <slot name="actions" />
          <Button v-if="isSending" variant="outline" size="sm" @click="stopTurn">Stop</Button>
          <Button
            size="sm"
            :variant="composerText.trim() ? 'default' : 'secondary'"
            :disabled="!composerText.trim()"
            @click="submit"
            >{{ isSending ? "Queue" : "Send" }}</Button
          >
        </div>
      </div>

      <TriggerMenu :triggers="triggers">
        <TriggerMenuContent
          side="top"
          align="start"
          class="z-50 min-w-64 max-w-sm rounded-lg border border-border bg-popover p-1 text-popover-foreground shadow-lg"
        >
          <TriggerMenuList v-slot="{ state }" class="max-h-60 overflow-auto">
            <div class="px-2 py-1 text-caption font-medium text-fg-muted">
              Workflows
            </div>
            <TriggerMenuEmpty class="px-2 py-2 text-label text-fg-muted">No matches</TriggerMenuEmpty>
            <TriggerMenuItem
              v-for="item in state.items as MenuEntry[]"
              :key="item.value"
              :value="item.value"
              :label="item.label"
              class="flex cursor-default items-baseline justify-between gap-3 rounded-md px-2 py-1.5 text-label outline-none data-highlighted:bg-accent data-highlighted:text-accent-foreground"
            >
              <span class="font-medium">{{ item.label }}</span>
              <span v-if="item.detail" class="truncate text-caption text-fg-muted">{{ item.detail }}</span>
            </TriggerMenuItem>
          </TriggerMenuList>
        </TriggerMenuContent>
      </TriggerMenu>

      <template #token="{ token }">
        <TokenInputToken
          class="mx-0.5 inline-flex items-center gap-1 rounded-sm border border-primary/25 bg-primary/10 px-1.5 py-0.5 align-baseline text-caption font-medium text-primary"
        >
          <span>@{{ token.label }}</span>
          <TokenInputTokenRemove
            :aria-label="`Remove ${token.label}`"
            class="cursor-pointer rounded-sm text-fg-muted hover:text-foreground"
          >
            <X aria-hidden="true" class="size-3" />
          </TokenInputTokenRemove>
        </TokenInputToken>
      </template>
    </TokenInput>
  </div>
</template>
