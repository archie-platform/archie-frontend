import { onScopeDispose, ref, shallowRef, type Ref, type ShallowRef } from "vue";

import { errors } from "@/copy/errors";
import { describeError } from "./api";

export interface Read<T> {
  /** Undefined until the first read succeeds. */
  data: ShallowRef<T | undefined>;
  error: Ref<string>;
  loading: Ref<boolean>;
  reload: () => Promise<void>;
}

/** useRead keeps one server read's loading, failed and loaded states apart,
 * and drops a response that settles after a newer read started. */
export function useRead<T>(read: () => Promise<T>): Read<T> {
  const data = shallowRef<T>();
  const error = ref("");
  const loading = ref(false);
  let generation = 0;
  async function reload(): Promise<void> {
    const current = ++generation;
    loading.value = true;
    try {
      const value = await read();
      if (current !== generation) return;
      data.value = value;
      error.value = "";
    } catch (cause) {
      if (current !== generation) return;
      error.value = describeError(cause, errors.common.unknown);
    } finally {
      if (current === generation) loading.value = false;
    }
  }
  return { data, error, loading, reload };
}

/** usePoll re-reads every intervalMs while the tab is visible, for views
 * whose data the live stream does not carry. */
export function usePoll(reload: () => unknown, intervalMs = 5000): void {
  const timer = setInterval(() => {
    if (!document.hidden) void reload();
  }, intervalMs);
  onScopeDispose(() => clearInterval(timer));
}
