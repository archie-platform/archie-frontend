<script setup lang="ts">
import { computed, watch } from "vue";
import { useRoute } from "vue-router";
import { useAccountsStore } from "@/accounts/accounts";
import { useOrgStore } from "@/stores/org";

const SYSTEM_IDENTITY_ID = "00000000-0000-5000-8000-000000000001";

const props = defineProps<{ id?: string | null; name?: string; kind?: string; orgId?: string; fallback?: string }>();
const org = useOrgStore();
const accounts = useAccountsStore();
const scope = computed(() => props.orgId || org.homeOrg);
const isSystem = computed(() => props.id === SYSTEM_IDENTITY_ID);
const recordName = computed(() => props.name === props.id ? undefined : props.name);

watch(() => [props.id, props.kind, props.orgId] as const, ([id, kind, orgId]) => {
  if (!id || id === SYSTEM_IDENTITY_ID || (kind && kind !== "user")) return;
  void org.loadOrg().then(() => org.readMembers(orgId || org.homeOrg))
    .catch(() => { /* Without a member list, keep the attribution supplied by the record. */ });
}, { immediate: true });

const member = computed(() => org.membersByOrg.get(scope.value)?.find((entry) => entry.identity_id === props.id));
const account = computed(() => accounts.status?.user?.id === props.id ? accounts.status?.user : undefined);
const kind = computed(() => props.kind || (isSystem.value ? "system" : undefined) || member.value?.kind || account.value?.kind);
// The member this page is already showing is not a link to the page it is on.
const route = useRoute();
const here = computed(
  () => route.name === "org-member" && String(route.params.id) === props.id,
);

const label = computed(() => recordName.value || member.value?.display_name || account.value?.display_name || (isSystem.value ? "System" : undefined) || props.id || props.fallback);
</script>

<template>
  <RouterLink
    v-if="id && kind === 'user' && scope && !here"
    :to="{ name: 'org-member', params: { id: id ?? '' }, query: { org: scope } }"
    class="text-link underline underline-offset-2 focus-visible:outline-2 focus-visible:outline-ring"
    @click.stop
  >{{ label }}</RouterLink>
  <span v-else>{{ label }}</span>
</template>
