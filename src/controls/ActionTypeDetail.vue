<script setup lang="ts">
import UserReference from "@/org/UserReference.vue";
import { onMounted } from "vue";
import { RouterLink } from "vue-router";

import { Empty, EmptyHeader, EmptyTitle } from "@/components/ui/empty";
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
        Autonomy proposal {{ p.from }} → {{ p.to }}, {{ p.state }}<template v-if="p.answered_by || p.answered_by_id"><span class="mx-1">by</span><UserReference :id="p.answered_by_id" :name="p.answered_by" /></template><span>, proposed</span><Timestamp :at="p.proposed_at" class="ms-1" />
      </li>
    </ul>
    <ul v-if="data.resets?.length" class="space-y-0.5">
      <li v-for="r in data.resets" :key="r.at">Reset {{ r.from }} → {{ r.to }}<span class="mx-1">by</span><UserReference :id="r.by" /><Timestamp :at="r.at" class="ms-1" /></li>
    </ul>
    <ul v-if="data.history?.length" class="space-y-0.5">
      <li v-for="h in data.history" :key="h.at + (h.run_id ?? '')">
        <Timestamp :at="h.at" /><span class="mx-1">·</span>{{ h.level }}<template v-if="h.target"><span class="mx-1">·</span>{{ h.target }}</template><template v-if="h.answered_by || h.answered_by_id"><span class="mx-1">·</span><span class="me-1">answered by</span><UserReference :id="h.answered_by_id" :name="h.answered_by" /></template><template v-if="h.refused_by"><span class="mx-1">·</span><span>refused by {{ h.refused_by }}</span></template>
        <template v-if="h.run_id"><span class="mx-1">·</span><RouterLink class="underline" :to="`/runs/${h.run_id}`">run</RouterLink></template>
      </li>
    </ul>
    <Empty v-if="!data.autonomy_proposals?.length && !data.resets?.length && !data.history?.length">
      <EmptyHeader><EmptyTitle>No decisions yet</EmptyTitle></EmptyHeader>
    </Empty>
  </div>
</template>
