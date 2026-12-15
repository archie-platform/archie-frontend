<script setup lang="ts">
// The server reports the organisations section false because it offers no
// writes; declaring it here would drop the page from the Instance strip.
definePage({
  name: "settings-organisations",
  meta: {
    navPath: "/settings",
    settings: true,
    label: "Organisations",
    description: "The organisations on this instance, and which one is active.",
  },
});

import { storeToRefs } from "pinia";
import { onMounted, ref } from "vue";
import { useRouter } from "vue-router";

import PageHeader from "@/base/PageHeader.vue";
import { ReadError } from "@/components/ui/read-error";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
import { Item, ItemActions, ItemContent, ItemDescription, ItemGroup, ItemTitle } from "@/components/ui/item";
import { useOrgStore } from "@/stores/org";
import { errors } from "@/copy/errors";
import { describeError } from "@/lib/api";

/**
 * The instance's tenants. Creating an org is an instance decision, so it lives
 * here rather than inside an org; opening one points the Organisation area at
 * it without changing the org the dashboard acts in.
 */
const orgStore = useOrgStore();
const { homeOrg, orgs } = storeToRefs(orgStore);
const router = useRouter();
const error = ref("");

async function load(): Promise<void> {
  try {
    await orgStore.loadOrg();
    error.value = "";
  } catch (cause) {
    error.value = describeError(cause, errors.common.unknown);
  }
}
onMounted(load);

function open(id: string): void {
  orgStore.viewOrg(id);
  void router.push("/org");
}
</script>

<template>
  <div>
    <PageHeader title="Organisations" />
    <ReadError v-if="error" :message="error" retry-label="Retry" class="mb-4" @retry="load" />
    <Empty v-else-if="!orgs.length"><EmptyHeader><EmptyTitle>No organisations</EmptyTitle></EmptyHeader></Empty>
    <ItemGroup v-else class="gap-2">
      <Item v-for="o in orgs" :key="o.id" variant="outline" size="sm">
        <ItemContent>
          <ItemTitle>
            <span>{{ o.name }}</span>
            <Badge v-if="o.id === homeOrg" variant="secondary">Current</Badge>
          </ItemTitle>
          <ItemDescription class="font-mono">{{ o.id }}</ItemDescription>
        </ItemContent>
        <ItemActions>
          <Button variant="outline" size="sm" @click="open(o.id)">Open</Button>
        </ItemActions>
      </Item>
    </ItemGroup>
  </div>
</template>
