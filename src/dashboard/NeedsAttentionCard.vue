<script setup lang="ts">
import { computed, onMounted } from "vue";
import { RouterLink } from "vue-router";

import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Item, ItemGroup } from "@/components/ui/item";
import { ReadError } from "@/components/ui/read-error";
import { Section } from "@/components/ui/section";
import { Timestamp } from "@/components/ui/timestamp";
import { api } from "@/lib/api";
import { proposalWaits, waitsOnPerson } from "@/lib/needs-attention";
import { LIST_PAGE_SIZE } from "@/lib/page-sizes";
import { useRead } from "@/lib/use-read";
import { useLiveResource } from "@/stores/session";

/** What waits on a person: approval requests, runs a step parked, and
 * proposals to approve or reject. Each links to where the answer is given. */
const approvals = useRead(() => api.approvals());
const runs = useRead(() => api.runs(LIST_PAGE_SIZE));
const proposals = useRead(() => api.proposals("pending"));
function reload(): void {
  void approvals.reload();
  void runs.reload();
  void proposals.reload();
}
onMounted(reload);
useLiveResource("work", reload);

interface Waiting {
  key: string;
  badge: string;
  title: string;
  caption: string;
  to: string;
  at?: string;
}

const waiting = computed<Waiting[]>(() => [
  ...(approvals.data.value ?? [])
    .filter((a) => waitsOnPerson(a, undefined))
    .map((a) => ({
      key: `approval:${a.id}`,
      badge: "Approval",
      title: a.summary || a.action,
      caption: [a.action, a.target].filter(Boolean).join(" on "),
      to: `/runs/${a.run_id}`,
      at: a.requested_at,
    })),
  ...(runs.data.value ?? [])
    .filter((r) => waitsOnPerson(undefined, r))
    .map((r) => ({
      key: `run:${r.id}`,
      badge: "Parked",
      title: r.workflow,
      caption: r.detail || r.error || "",
      to: `/runs/${r.id}`,
      at: r.created_at,
    })),
  ...(proposals.data.value ?? [])
    .filter((p) => proposalWaits(p))
    .map((p) => ({
      key: `proposal:${p.id}`,
      badge: "Proposal",
      title: p.title,
      caption: p.summary,
      to: `/proposals/${p.id}`,
      at: p.created_at,
    })),
]);

// Each row is cheap, but the full list is one click away on the runs page.
const shown = computed(() => waiting.value.slice(0, 5));
const error = computed(() => approvals.error.value || runs.error.value || proposals.error.value);
</script>

<template>
  <ReadError v-if="error" :message="error" retry-label="Retry" @retry="reload" />
  <Section v-else-if="waiting.length" title="Needs attention" class="mb-0">
    <template #action>
      <Button variant="ghost" size="sm" as-child><RouterLink to="/runs">{{ waiting.length > shown.length ? `All ${waiting.length}` : "All runs" }}</RouterLink></Button>
    </template>
    <ItemGroup>
      <Item v-for="item in shown" :key="item.key" as="li" variant="outline" size="xs">
        <Badge variant="warn">{{ item.badge }}</Badge>
        <div class="min-w-0 flex-1">
          <RouterLink :to="item.to" class="block truncate font-medium hover:underline">{{ item.title }}</RouterLink>
          <p class="truncate text-caption text-fg-muted">
            {{ item.caption }}<template v-if="item.at"><span class="mx-1">·</span><Timestamp :at="item.at" /></template>
          </p>
        </div>
        <Button as-child size="sm"><RouterLink :to="item.to">Review</RouterLink></Button>
      </Item>
    </ItemGroup>
  </Section>
</template>
