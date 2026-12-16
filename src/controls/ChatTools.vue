<script setup lang="ts">
import ActionError from "@/components/ui/action-error/ActionError.vue";
import { computed, onMounted, ref } from "vue";

import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { ReadError } from "@/components/ui/read-error";
import { Section } from "@/components/ui/section";
import { Skeleton } from "@/components/ui/skeleton";
import { Switch } from "@/components/ui/switch";
import { Timestamp } from "@/components/ui/timestamp";
import { errors } from "@/copy/errors";
import { api, describeError, type ChatTool } from "@/lib/api";
import { useRead } from "@/lib/use-read";
import UserReference from "@/org/UserReference.vue";

const { data, error, reload } = useRead(() => api.chatTools());
onMounted(reload);

const tools = computed(() => data.value?.tools ?? []);
const busy = ref<Record<string, boolean>>({});
const actionError = ref("");

async function toggle(tool: ChatTool, offered: boolean): Promise<void> {
  if (busy.value[tool.name]) return;
  busy.value[tool.name] = true;
  actionError.value = "";
  try {
    const updated = await api.setChatTool(tool.name, !offered);
    data.value = { tools: tools.value.map((row) => (row.name === updated.name ? updated : row)) };
  } catch (cause) {
    actionError.value = describeError(cause, errors.common.unknown);
  } finally {
    busy.value[tool.name] = false;
  }
}
</script>

<template>
  <Section title="Chat tools" description="Archie offers these tools in chat; switching one off hides it from chat and refuses calls to it.">
    <ReadError v-if="error" :message="error" retry-label="Retry" @retry="reload" />
    <div v-else-if="!data" role="status" aria-label="Loading chat tools" class="space-y-2">
      <Skeleton class="h-10 w-full" />
      <Skeleton class="h-10 w-full" />
    </div>
    <Empty v-else-if="!tools.length">
      <EmptyHeader><EmptyTitle>No tools offered</EmptyTitle></EmptyHeader>
    </Empty>
    <template v-else>
      <ActionError v-if="actionError" :message="actionError" class="mb-3" />
      <ItemGroup aria-label="Chat tools">
        <Item v-for="tool in tools" :key="tool.name" as="li" variant="outline">
          <ItemContent class="min-w-0">
            <ItemTitle class="font-mono">{{ tool.name }}</ItemTitle>
            <ItemDescription v-if="tool.description">{{ tool.description }}</ItemDescription>
            <ItemDescription v-if="tool.disabled" class="text-fg-subtle">
              Off<template v-if="tool.disabled_by"> by <UserReference :id="tool.disabled_by" /></template><template v-if="tool.disabled_at">, <Timestamp :at="tool.disabled_at" /></template>
            </ItemDescription>
          </ItemContent>
          <ItemActions>
            <Switch
              :model-value="!tool.disabled"
              :disabled="!tool.editable || busy[tool.name]"
              :aria-label="`Offer ${tool.name} in chat`"
              @update:model-value="(offered: boolean) => toggle(tool, offered)"
            />
          </ItemActions>
        </Item>
      </ItemGroup>
    </template>
  </Section>
</template>
