import { onMounted } from "vue";

import { api } from "@/lib/api";
import { usePoll, useRead } from "@/lib/use-read";

/** The binary's health, read on mount and every 15 seconds. The Home page and
 * the Status page share it. */
export function useSystemHealth() {
  const read = useRead(() => api.systemHealth());
  onMounted(read.reload);
  usePoll(read.reload, 15_000);
  return read;
}
