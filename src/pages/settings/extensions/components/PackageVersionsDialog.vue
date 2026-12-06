<script setup lang="ts">
import { computed } from "vue";
import { Download, Trash2 } from "@lucide/vue";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Item, ItemActions, ItemContent, ItemGroup, ItemTitle } from "@/components/ui/item";
import { Switch } from "@/components/ui/switch";
import { Timestamp } from "@/components/ui/timestamp";
import { grants, useExtensionsStore, type PackageVersion } from "@/stores/extensions";

/** A package's versions: accept one, run one by default, or remove one that
 * nothing runs. */
const props = defineProps<{ name: string }>();
const open = defineModel<boolean>("open", { required: true });

const store = useExtensionsStore();
const pkg = computed(() => store.packages.find((p) => p.name === props.name));
const entry = computed(() => store.catalogue.find((e) => e.name === props.name));
const versions = computed(() => [...(pkg.value?.versions ?? [])].reverse());
const current = computed(() => pkg.value?.versions?.find((v) => v.default));
const fetchable = computed(() => entry.value?.versions?.some((v) => v.version === entry.value?.latest && !v.registered) ?? false);

// What a version asks for beyond what the default version was granted.
function added(v: PackageVersion): string[] {
  const held = current.value?.accepted;
  const heldEgress = held?.egress ?? [];
  const heldEnv = held?.env ?? [];
  const heldCredentials = held?.credentials ?? [];
  const want = v.declared;
  const egress = want.egress ?? [];
  const env = want.env ?? [];
  const credentials = want.credentials ?? [];
  const lines = [
    ...egress.filter((host) => !heldEgress.includes(host)).map((host) => `egress: ${host}`),
    ...env.filter((name) => !heldEnv.includes(name)).map((name) => `env: ${name}`),
    ...credentials.filter((slot) => !heldCredentials.includes(slot)).map((slot) => `credential: ${slot}`),
  ];
  if (!egress.length && heldEgress.length) lines.unshift("network: unrestricted");
  return lines;
}
</script>

<template>
  <Dialog v-model:open="open">
    <DialogContent class="max-h-[90dvh] overflow-y-auto sm:max-w-2xl">
      <DialogHeader><DialogTitle>{{ pkg?.display_name || name }} versions</DialogTitle></DialogHeader>
      <div v-if="pkg?.managed" class="flex items-center justify-between gap-3">
        <Button v-if="fetchable" variant="outline" size="sm" :disabled="!!store.busy" @click="store.registerVersion(name, entry?.latest)">
          <Download data-icon="inline-start" />Fetch {{ entry?.latest }}
        </Button>
        <span v-else />
        <Switch
          :model-value="pkg.update_policy === 'auto'"
          :disabled="!!store.busy"
          aria-label="Auto-update"
          title="Auto-update"
          @update:model-value="(value: boolean) => store.setUpdatePolicy(name, value ? 'auto' : 'manual')"
        />
      </div>
      <ItemGroup :aria-label="`${name} versions`">
        <Item v-for="v in versions" :key="v.version" as="li" variant="outline" class="items-start">
          <ItemContent class="min-w-0">
            <ItemTitle>
              <span class="font-mono">{{ v.version }}</span>
              <Badge v-if="v.default" variant="ok">Default</Badge>
              <Badge v-if="!v.accepted" variant="warn">Not accepted</Badge>
              <span v-if="v.installations" class="text-caption font-normal text-fg-subtle">{{ v.installations }} running</span>
            </ItemTitle>
            <Timestamp :at="v.created_at" class="text-caption text-fg-subtle" />
            <ul v-if="!v.accepted" class="font-mono text-caption">
              <li v-for="line in (current ? added(v) : grants(v.declared))" :key="line">{{ line }}</li>
            </ul>
          </ItemContent>
          <ItemActions>
            <Button v-if="!v.accepted" size="sm" :disabled="!!store.busy" @click="store.acceptVersion(name, v.version)">Accept</Button>
            <Button v-else-if="!v.default" variant="outline" size="sm" :disabled="!!store.busy" @click="store.setDefaultVersion(name, v.version)">Run</Button>
            <Button
              v-if="!v.default && !v.installations"
              variant="ghost"
              size="icon-sm"
              :aria-label="`Remove ${v.version}`"
              :title="`Remove ${v.version}`"
              :disabled="!!store.busy"
              @click="store.removeVersion(name, v.version)"
              ><Trash2
            /></Button>
          </ItemActions>
        </Item>
      </ItemGroup>
    </DialogContent>
  </Dialog>
</template>
