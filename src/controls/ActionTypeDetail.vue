<script setup lang="ts">
import UserReference from "@/org/UserReference.vue";
import { onMounted } from "vue";
import { RouterLink } from "vue-router";

import { ReadError } from "@/components/ui/read-error";
import { Skeleton } from "@/components/ui/skeleton";
import { Timestamp } from "@/components/ui/timestamp";
import { api } from "@/lib/api";
import { useRead } from "@/lib/use-read";

/** An action type's recent decisions, autonomy proposals and resets. */
const props = defineProps<{ id: string }>();
const { data, error, reload } = useRead(() => api.actionType(props.id));
onMounted(reload);
</script>

<template>
  <ReadError v-if="error" :message="error" retry-label="Retry" @retry="reload" />
  <Skeleton v-else-if="!data" class="h-12 w-full" />
  <div v-else class="space-y-2 text-caption" @click.stop>
    <p v-if="data.tightened_because">Tightened <Timestamp :at="data.tightened_at" />: {{ data.tightened_because }}</p>
    <ul v-if="data.autonomy_proposals?.length" class="space-y-0.5">
      <li v-for="p in data.autonomy_proposals" :key="p.id">
        Autonomy proposal {{ p.from }} → {{ p.to }}, {{ p.state }}<template v-if="p.answered_by || p.answered_by_id"> by <UserReference :id="p.answered_by_id" :name="p.answered_by" /></template>, proposed <Timestamp :at="p.proposed_at" />
      </li>
    </ul>
    <ul v-if="data.resets?.length" class="space-y-0.5">
      <li v-for="r in data.resets" :key="r.at">Reset {{ r.from }} → {{ r.to }} by <UserReference :id="r.by" /> <Timestamp :at="r.at" /></li>
    </ul>
    <ul v-if="data.history?.length" class="space-y-0.5">
      <li v-for="h in data.history" :key="h.at + (h.run_id ?? '')">
        <Timestamp :at="h.at" /> · {{ h.level }}<template v-if="h.target"> · {{ h.target }}</template><template v-if="h.answered_by || h.answered_by_id"> · answered by <UserReference :id="h.answered_by_id" :name="h.answered_by" /></template><template v-if="h.refused_by"> · refused by {{ h.refused_by }}</template>
        <template v-if="h.run_id"> · <RouterLink class="underline" :to="`/runs/${h.run_id}`">run</RouterLink></template>
      </li>
    </ul>
    <p v-if="!data.autonomy_proposals?.length && !data.resets?.length && !data.history?.length" class="text-fg-muted">No decisions yet.</p>
  </div>
</template>
