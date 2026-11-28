import { computed, onMounted, ref, watch, type ComputedRef, type Ref } from "vue";
import { useRoute, useRouter, type LocationQuery, type LocationQueryValue } from "vue-router";

import { useRead, type Read } from "./use-read.ts";

/** The filter parameter lists carry: conditions joined by ^, each field=value,
 * field!=value or fieldLIKEtext, compared ignoring case by the server. */
const SYS_QUERY = "sys_query";

/** sysQueryOf reads the filter out of a route query, which is an array when the
 * name repeats, and drops the surrounding space an operator's paste brings. */
function sysQueryOf(value: LocationQueryValue | LocationQueryValue[] | undefined): string {
  const first = (Array.isArray(value) ? value.find((item) => item) : value) ?? "";
  return typeof first === "string" ? first.trim() : "";
}

/** queryWithSysQuery puts `sysQuery` into `query` beside every other parameter,
 * and removes the parameter when the filter is empty so the URL says what it
 * filters by. */
function queryWithSysQuery(query: LocationQuery, sysQuery: string): LocationQuery {
  const next: LocationQuery = { ...query };
  delete next[SYS_QUERY];
  const trimmed = sysQuery.trim();
  if (trimmed) next[SYS_QUERY] = trimmed;
  return next;
}

export interface SysQuery {
  /** What the URL carries, so back, forward and a deep link all move it. */
  query: ComputedRef<string>;
  /** The text a field shows until it is committed; Enter commits it. */
  draft: Ref<string>;
  commit: () => void;
  clear: () => void;
}

/** useSysQuery keeps one list's filter in the URL. Each control owns an
 * instance: the URL is the state, so they cannot disagree. */
export function useSysQuery(): SysQuery {
  const route = useRoute();
  const router = useRouter();
  const query = computed(() => sysQueryOf(route.query[SYS_QUERY]));
  const draft = ref(query.value);
  watch(query, (value) => {
    draft.value = value;
  });
  function replace(sysQuery: string): void {
    void router.replace({ query: queryWithSysQuery(route.query, sysQuery) });
  }
  return {
    query,
    draft,
    commit: () => replace(draft.value),
    clear: () => {
      draft.value = "";
      replace("");
    },
  };
}

/** useFilteredList reads a list through the URL's filter and re-reads when it
 * changes. `query` tells a page with no rows apart from one whose filter
 * matched none. */
export function useFilteredList<T>(read: (sysQuery: string) => Promise<T>): Read<T> & { query: ComputedRef<string>; clear: () => void } {
  const { query, clear } = useSysQuery();
  // useRead drops a response that settles after a newer read started, so a
  // slow unfiltered answer cannot land over a filtered one.
  const list = useRead(() => read(query.value));
  watch(query, () => void list.reload());
  onMounted(() => void list.reload());
  return { ...list, query, clear };
}
