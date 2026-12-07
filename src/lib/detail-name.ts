import { onScopeDispose, ref, watchEffect } from "vue";

/**
 * The name of the record a detail page is showing, for the breadcrumb. An
 * address carries an id; the thing an operator is looking at has a name, and
 * the crumb should say that name. A page sets it while it is mounted, and the
 * shell falls back to the address when nothing named it (a run, whose workflow
 * name already titles the page, keeps its truncated id).
 */
export const detailName = ref("");

export function useDetailName(name: () => string | undefined): void {
  watchEffect(() => {
    detailName.value = name()?.trim() ?? "";
  });
  onScopeDispose(() => {
    detailName.value = "";
  });
}
