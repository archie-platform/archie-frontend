<script setup lang="ts">
import { computed, onMounted, ref } from "vue";
import { useIntervalFn } from "@vueuse/core";
import QRCode from "qrcode";

import ActionError from "@/components/ui/action-error/ActionError.vue";
import { ReadError } from "@/components/ui/read-error";
import { Button } from "@/components/ui/button";
import { Item, ItemActions, ItemContent, ItemGroup } from "@/components/ui/item";
import { Section } from "@/components/ui/section";
import { errors } from "@/copy/errors";
import { api, describeError, type ChannelLink, type ChannelLinks } from "@/lib/api";

/** Links the signed-in account to the channel accounts it answers approvals
 * from. Shown only while an installed connector can link. */
const props = defineProps<{ welcome?: boolean }>();

interface Pending {
  url: string;
  qr: string;
  expiresAt: number;
}

const links = ref<ChannelLinks | null>(null);
const pending = ref<Record<string, Pending>>({});
const loadError = ref("");
const error = ref("");
const busy = ref(false);

const label = (connector: string) => connector.charAt(0).toUpperCase() + connector.slice(1);
const linkedOn = (connector: string): ChannelLink[] => (links.value?.linked ?? []).filter((l) => l.connector === connector);
const waiting = computed(() => Object.keys(pending.value).length > 0);

async function load(): Promise<void> {
  try {
    links.value = await api.channelLinks();
    loadError.value = "";
  } catch (cause) {
    loadError.value = describeError(cause, errors.common.unknown);
    return;
  }
  settle();
}

/** A code that was used or ran out stops waiting. */
function settle(): void {
  for (const connector of Object.keys(pending.value)) {
    const fresh = linkedOn(connector).some((l) => Date.parse(l.linked_at) >= pending.value[connector]!.expiresAt - CODE_LIFETIME_MS);
    if (fresh || Date.now() >= pending.value[connector]!.expiresAt) delete pending.value[connector];
  }
  if (!waiting.value) stop();
}

/** Matches the server's link code lifetime. */
const CODE_LIFETIME_MS = 10 * 60 * 1000;
const { pause: stop, resume: poll } = useIntervalFn(() => void load(), 2_000, { immediate: false });

async function run(action: () => Promise<void>): Promise<void> {
  busy.value = true;
  try {
    await action();
    error.value = "";
  } catch (cause) {
    error.value = describeError(cause, errors.common.unknown);
  } finally {
    busy.value = false;
  }
}

const begin = (connector: string) =>
  run(async () => {
    const start = await api.beginChannelLink(connector);
    pending.value[connector] = {
      url: start.url,
      qr: await QRCode.toDataURL(start.url, { margin: 1, width: 192 }),
      expiresAt: Date.parse(start.expires_at),
    };
    poll();
  });

/** Hides a code the operator no longer wants to use. */
function cancel(connector: string): void {
  delete pending.value[connector];
  if (!waiting.value) stop();
}

const unlink = (link: ChannelLink) =>
  run(async () => {
    await api.unlinkChannel(link.connector, link.subject);
    await load();
  });

onMounted(load);
</script>

<template>
  <Section v-if="links?.connectors?.length || loadError || error" :title="props.welcome ? 'Link your channels' : 'Linked accounts'">
    <ReadError v-if="loadError" :message="loadError" retry-label="Retry" class="mb-3" @retry="load" />
    <ActionError v-if="error" :message="error" class="mb-3" />
    <ItemGroup v-if="links" class="gap-3">
      <div v-for="connector in links.connectors ?? []" :key="connector" class="space-y-2">
        <Item v-for="link in linkedOn(connector)" :key="link.subject" as="li" variant="outline" size="xs">
          <ItemContent class="min-w-0 truncate">{{ label(connector) }}: Linked as {{ link.name || link.subject }}</ItemContent>
          <ItemActions>
            <Button variant="ghost" size="sm" class="text-danger" :disabled="busy" @click="unlink(link)">Unlink</Button>
          </ItemActions>
        </Item>
        <div v-if="pending[connector]" class="flex flex-wrap items-center gap-4">
          <img :src="pending[connector].qr" :alt="`QR code to link ${label(connector)}`" width="192" height="192" class="rounded-md bg-white" />
          <div class="space-y-2">
            <div class="flex flex-wrap gap-2">
              <Button as-child><a :href="pending[connector].url" target="_blank" rel="noopener">Open in {{ label(connector) }}</a></Button>
              <Button variant="ghost" @click="cancel(connector)">Cancel</Button>
            </div>
            <p class="text-caption text-fg-muted">Scan the code or open the link, then press Start.</p>
          </div>
        </div>
        <Button v-else-if="!linkedOn(connector).length" :disabled="busy" @click="begin(connector)">Link your {{ label(connector) }}</Button>
        <Button v-else variant="outline" size="sm" :disabled="busy" @click="begin(connector)">Link another {{ label(connector) }} account</Button>
      </div>
    </ItemGroup>
  </Section>
</template>
