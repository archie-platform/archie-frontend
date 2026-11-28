<script setup lang="ts">
import { ShieldQuestion } from "@lucide/vue";
import { ref } from "vue";

import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemDescription, ItemMedia, ItemTitle } from "@/components/ui/item";
import { ReadError } from "@/components/ui/read-error";
import { errors } from "@/copy/errors";
import { describeError } from "@/lib/api";
import { answerAsk } from "./state";
import type { ChatAsk } from "./types";

const props = defineProps<{ ask: ChatAsk }>();

const error = ref("");
// The last answer tried, so a failed answer can be retried from the error.
let lastAnswer = false;

async function answer(approve: boolean): Promise<void> {
  lastAnswer = approve;
  try {
    await answerAsk(props.ask, approve);
    error.value = "";
  } catch (err) {
    error.value = describeError(err, errors.chat.ask.answer);
  }
}
</script>

<template>
  <ReadError v-if="error" :message="error" retry-label="Retry answer" class="mt-2" @retry="answer(lastAnswer)" />
  <Item variant="outline" size="sm" class="mt-2" role="group" :aria-label="ask.prompt">
    <ItemMedia variant="icon"><ShieldQuestion /></ItemMedia>
    <ItemContent>
      <ItemTitle>Allow {{ ask.prompt }}?</ItemTitle>
      <ItemDescription v-if="ask.detail" class="font-mono text-caption break-all">{{ ask.detail }}</ItemDescription>
    </ItemContent>
    <ItemActions class="flex-wrap">
      <Button size="sm" variant="outline" @click="answer(false)">Deny</Button>
      <Button size="sm" @click="answer(true)">Approve</Button>
    </ItemActions>
  </Item>
</template>
