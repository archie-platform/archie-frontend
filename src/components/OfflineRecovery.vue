<script setup lang="ts">
import { computed, ref } from "vue";
import { ChevronDown, RefreshCw, WifiOff } from "@lucide/vue";

import Logo from "@/components/topbar/Logo.vue";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Collapsible, CollapsibleContent, CollapsibleTrigger } from "@/components/ui/collapsible";
import { errors } from "@/copy/errors";
import { formatFailureKind, type ReachabilityFailure } from "@/lib/reachability";

const props = withDefaults(
  defineProps<{
    variant?: "card" | "bar";
    showLogo?: boolean;
    retryInSeconds: number;
    retrying: boolean;
    failure: ReachabilityFailure | null;
    fallbackMessage?: string;
  }>(),
  {
    variant: "card",
    showLogo: false,
    fallbackMessage: "",
  },
);

const emit = defineEmits<{ retry: [] }>();
const detailsOpen = ref(false);

const retryStatus = computed(() => {
  if (props.retrying) return errors.app.reconnectingNow;
  if (props.retryInSeconds > 0) return errors.app.reconnectingIn(props.retryInSeconds);
  return errors.app.retrying;
});

const failureKind = computed(() => formatFailureKind(props.failure));
const failureEndpoint = computed(() => props.failure?.endpoint || "");
const failureTime = computed(() => {
  if (!props.failure?.at) return "";
  return new Date(props.failure.at).toLocaleTimeString(undefined, {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
  });
});
const hasDiagnostics = computed(() => Boolean(props.failure || props.fallbackMessage));
</script>

<template>
  <Card v-if="variant === 'card'" class="w-full max-w-lg gap-0 px-6 py-6 shadow-sm" role="alert" aria-live="polite">
    <div v-if="showLogo" class="mb-4"><Logo /></div>
    <div class="flex items-start gap-3">
      <div class="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-lg bg-danger/10 text-danger">
        <WifiOff class="size-4" aria-hidden="true" />
      </div>
      <div class="min-w-0 flex-1">
        <h1 class="text-title font-medium text-foreground">{{ errors.app.notAnswering }}</h1>
        <p class="mt-1.5 text-label text-fg-muted" role="status">{{ retryStatus }}</p>
      </div>
    </div>

    <div class="mt-5 flex flex-wrap items-center gap-3">
      <Button size="sm" variant="outline" :disabled="retrying" @click="emit('retry')">
        <RefreshCw class="size-3.5" :class="retrying && 'animate-spin'" aria-hidden="true" />
        <span>Retry now</span>
      </Button>
      <Collapsible v-if="hasDiagnostics" v-model:open="detailsOpen" class="contents">
        <CollapsibleTrigger as-child>
          <Button size="sm" variant="ghost" class="text-fg-muted hover:text-foreground">
            <span>Details</span>
            <ChevronDown class="size-3.5 transition-transform" :class="detailsOpen && 'rotate-180'" aria-hidden="true" />
          </Button>
        </CollapsibleTrigger>
        <CollapsibleContent class="mt-1 w-full rounded-md border border-border bg-muted/40 px-3 py-2.5 text-caption text-fg-muted">
          <dl class="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1">
            <dt class="font-medium text-foreground">Status</dt>
            <dd class="font-mono">{{ failureKind }}</dd>
            <template v-if="failureEndpoint">
              <dt class="font-medium text-foreground">Endpoint</dt>
              <dd class="truncate font-mono" :title="failureEndpoint">{{ failureEndpoint }}</dd>
            </template>
            <template v-if="failureTime">
              <dt class="font-medium text-foreground">Last attempt</dt>
              <dd class="font-mono">{{ failureTime }}</dd>
            </template>
            <template v-if="failure?.message || fallbackMessage">
              <dt class="font-medium text-foreground">Message</dt>
              <dd class="break-words">{{ failure?.message || fallbackMessage }}</dd>
            </template>
          </dl>
        </CollapsibleContent>
      </Collapsible>
    </div>
  </Card>

  <div v-else class="border-b border-danger/25 bg-danger/10 px-6 py-2 lg:px-8 max-lg:px-4" role="alert" aria-live="polite">
    <Collapsible v-model:open="detailsOpen">
      <div class="flex flex-wrap items-center gap-x-3 gap-y-1.5">
        <WifiOff class="size-4 shrink-0 text-danger" aria-hidden="true" />
        <span class="text-label font-medium text-foreground">{{ errors.app.notAnswering }}</span>
        <span class="text-caption text-fg-muted" role="status">{{ retryStatus }}</span>
        <div class="flex items-center gap-1.5">
          <Button size="xs" variant="outline" :disabled="retrying" @click="emit('retry')">
            <RefreshCw class="size-3" :class="retrying && 'animate-spin'" aria-hidden="true" />
            <span>Retry now</span>
          </Button>
          <CollapsibleTrigger v-if="hasDiagnostics" as-child>
            <Button size="xs" variant="ghost" class="text-fg-muted hover:text-foreground">
              <span>Details</span>
              <ChevronDown class="size-3 transition-transform" :class="detailsOpen && 'rotate-180'" aria-hidden="true" />
            </Button>
          </CollapsibleTrigger>
        </div>
      </div>
      <CollapsibleContent v-if="hasDiagnostics" class="mt-2 pb-1 text-caption text-fg-muted">
        <div class="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono">
          <span>{{ failureKind }}</span>
          <span v-if="failureEndpoint" :title="failureEndpoint">{{ failureEndpoint }}</span>
          <span v-if="failureTime">Last attempt {{ failureTime }}</span>
        </div>
      </CollapsibleContent>
    </Collapsible>
  </div>
</template>
