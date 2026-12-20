import { defineStore } from "pinia";
import { reactive, ref } from "vue";

import type { AccessDecision, AccessDecisionsResponse } from "@/audit/decisions";
import { errors } from "@/copy/errors";
import { ApiError, api, describeError } from "@/lib/api";
import { LIST_PAGE_SIZE_DENSE } from "@/lib/page-sizes";

/** What narrows the list; an empty field matches everything. `since` and
 * `until` are datetime-local values, read in the browser's time zone. */
export interface DecisionFilters {
  principal: string;
  action: string;
  kind: string;
  /** "any", or one outcome the server records. */
  outcome: string;
  since: string;
  until: string;
}

const noFilters = (): DecisionFilters => ({ principal: "", action: "", kind: "", outcome: "any", since: "", until: "" });

const toISO = (local: string): string => (local ? new Date(local).toISOString() : "");

/** The caller's org's recorded access decisions, newest first, a page at a time. */
export const useDecisionsStore = defineStore("decisions", () => {
  const decisions = ref<AccessDecision[]>([]);
  const filters = reactive<DecisionFilters>(noFilters());
  const more = ref(false);
  const loading = ref(false);
  const error = ref("");
  // A response for filters or a page the operator has since replaced is dropped.
  let attempt = 0;

  /** load reads the first page, or the next one after those already shown. */
  async function load(next = false): Promise<void> {
    const mine = ++attempt;
    loading.value = true;
    try {
      const response = await api.decisions<AccessDecisionsResponse>({
        principal: filters.principal.trim(),
        action: filters.action.trim(),
        kind: filters.kind.trim(),
        outcome: filters.outcome === "any" ? "" : filters.outcome,
        since: toISO(filters.since),
        until: toISO(filters.until),
        limit: LIST_PAGE_SIZE_DENSE,
        offset: next ? decisions.value.length : 0,
      });
      if (mine !== attempt) return;
      decisions.value = next ? [...decisions.value, ...(response.decisions ?? [])] : (response.decisions ?? []);
      more.value = response.more;
      error.value = "";
    } catch (err) {
      if (mine !== attempt) return;
      error.value = err instanceof ApiError && err.status === 503
        ? errors.stores.decisions.unavailable
        : describeError(err, errors.common.unknown);
    } finally {
      if (mine === attempt) loading.value = false;
    }
  }

  function clear(): void {
    Object.assign(filters, noFilters());
    void load();
  }

  return { decisions, filters, more, loading, error, load, clear };
});
