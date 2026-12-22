import { defineStore } from "pinia";
import { ref } from "vue";

import { api } from "../lib/api.ts";
import { needsAttention } from "../lib/needs-attention.ts";
import { LIST_PAGE_SIZE } from "../lib/page-sizes.ts";

/** How much waits on a person, as the shell badges it on every page. Read from
 * the operations that answer it, so a page shows the count without loading the
 * dashboard. */
export const useAttentionStore = defineStore("attention", () => {
  const count = ref(0);
  const proposalsCount = ref(0);

  async function load(): Promise<void> {
    // A failed read keeps the last count: the badge is a hint, and a blink to
    // zero would read as nothing waiting.
    const [approvals, runs, proposals] = await Promise.all([
      api.approvals().catch(() => undefined),
      api.runs(LIST_PAGE_SIZE).catch(() => undefined),
      api.proposals("pending").catch(() => undefined),
    ]);
    if (approvals === undefined && runs === undefined && proposals === undefined) return;
    if (proposals !== undefined) proposalsCount.value = proposals.length;
    count.value = needsAttention(approvals ?? [], runs ?? [], proposals ?? []);
  }

  return { count, proposalsCount, load };
});
