<script setup lang="ts">
import { computed, onMounted, ref } from "vue";

import { useOrgStore } from "@/stores/org";
import { errors } from "@/copy/errors";
import { describeError } from "@/lib/api";

const orgStore = useOrgStore();
const failed = ref("");

onMounted(() => void orgStore.loadOrg().catch((cause) => (failed.value = describeError(cause, errors.common.unknown))));

// A failed read leaves the name unknown, and an unknown name is no crumb: the
// shell already says Archie is not answering.
const name = computed(() => orgStore.orgs.find((o) => o.id === orgStore.homeOrg)?.name ?? (failed.value ? "" : "Loading…"));
</script>

<template>
  <span v-if="name" class="max-w-40 truncate px-2 text-label font-medium max-sm:max-w-20" :title="failed || undefined" :aria-label="`Organisation: ${name}`">{{ name }}</span>
</template>
