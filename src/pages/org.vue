<script setup lang="ts">
definePage({
  meta: {
    label: "Organisation Settings",
    description: "People, access and policies.",
    navPath: "/org",
    section: "org",
    org: true,
  },
});

import { errors } from "@/copy/errors";
import { describeError } from "@/lib/api";
import { ReadError } from "@/components/ui/read-error";
import { storeToRefs } from "pinia";
import { computed, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";

import PageHeader from "@/base/PageHeader.vue";
import NavStrip from "@/base/NavStrip.vue";
import { Button } from "@/components/ui/button";
import { hiddenPaths, orgNav } from "@/lib/nav";
import { useOrgStore } from "@/stores/org";
import { useSessionStore } from "@/stores/session";

/**
 * The Organisation area's frame: the section's own h1 and tab strip, then the
 * org every section below is about. The topbar switches the org you act in; an
 * instance admin opens any other org from Instance > Organisations.
 */
const orgStore = useOrgStore();
const { homeOrg, org } = storeToRefs(orgStore);
const session = useSessionStore();
const items = computed(() => orgNav(hiddenPaths(session.sections)));
const error = ref("");

// Policies and models act on the caller's own org server-side, so an instance
// admin looking at another org is sent back rather than editing the wrong one.
const OWN_ORG_ONLY = ["/org/policies"];
const away = computed(() => !!org.value && org.value.id !== homeOrg.value);
const route = useRoute();
const router = useRouter();
watch([away, () => route.path], ([isAway]) => {
  if (isAway && OWN_ORG_ONLY.includes(route.path)) void router.replace("/org");
});

async function load(): Promise<void> {
  try {
    await orgStore.loadOrg();
    error.value = "";
  } catch (cause) {
    error.value = describeError(cause, errors.common.unknown);
  }
}
onMounted(load);
</script>

<template>
  <div>
    <PageHeader title="Organisation Settings" />
    <NavStrip label="Organisation Settings" variant="line" :items="items" class="mb-4" />

    <!-- The topbar names the org you act in. Only an instance admin who
         opened another org from Instance > Organisations needs it named here,
         with the way back. -->
    <div v-if="org && away" class="mb-4 flex flex-wrap items-center gap-2">
      <p class="text-title font-semibold tracking-[-0.01em]">{{ org.name }}</p>
      <Button variant="ghost" size="sm" @click="orgStore.viewOrg(homeOrg)">Back to your organisation</Button>
    </div>

    <ReadError v-if="error" :message="error" retry-label="Retry" class="mb-4" @retry="load" />

    <!-- The sections need the org id, so they wait for the one read; keying on
         it remounts the open section when an instance admin switches org. -->
    <RouterView v-if="org" :key="org.id" />
  </div>
</template>
