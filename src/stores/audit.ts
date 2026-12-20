import { defineStore } from "pinia";
import { ref } from "vue";
import { errors } from "@/copy/errors";
import { ApiError, api, describeError, type AuditEvent, type QueryParams } from "@/lib/api";
import { EXPORT_PAGE_SIZE, LIST_PAGE_SIZE_DENSE } from "@/lib/page-sizes";

export interface AuditFilters {
  category: string;
  action: string;
  actor: string;
  since: string;
  until: string;
}

const EMPTY_FILTERS: AuditFilters = {
  category: "",
  action: "",
  actor: "",
  since: "",
  until: "",
};

function toRFC3339(value: string): string {
  const trimmed = value.trim();
  if (!trimmed) return "";
  const parsed = new Date(trimmed);
  return Number.isNaN(parsed.getTime()) ? trimmed : parsed.toISOString();
}

export const useAuditStore = defineStore("audit", () => {
  const events = ref<AuditEvent[]>([]);
  const more = ref(false);
  const loading = ref(false);
  const error = ref("");
  const filters = ref<AuditFilters>({ ...EMPTY_FILTERS });

  let attempt = 0;

  function queryParams(extra: QueryParams = {}): QueryParams {
    return {
      category: filters.value.category.trim(),
      action: filters.value.action.trim(),
      actor: filters.value.actor.trim(),
      since: toRFC3339(filters.value.since),
      until: toRFC3339(filters.value.until),
      ...extra,
    };
  }

  async function load(reset = true): Promise<void> {
    const seq = ++attempt;
    loading.value = true;
    error.value = "";
    try {
      const offset = reset ? 0 : events.value.length;
      const reply = await api.auditEvents(queryParams({ limit: LIST_PAGE_SIZE_DENSE, offset }));
      if (seq !== attempt) return;
      const rows = reply.events ?? [];
      events.value = reset ? rows : [...events.value, ...rows];
      more.value = Boolean(reply.more);
    } catch (cause) {
      if (seq !== attempt) return;
      if (cause instanceof ApiError && cause.status === 503) {
        error.value = "Audit store unavailable";
        return;
      }
      error.value = describeError(cause, errors.common.unknown);
    } finally {
      if (seq === attempt) loading.value = false;
    }
  }

  function resetFilters(): void {
    filters.value = { ...EMPTY_FILTERS };
    void load(true);
  }

  function exportUrl(format: "jsonl" | "csv"): string {
    return api.auditExportUrl(queryParams({ limit: EXPORT_PAGE_SIZE, format }));
  }

  return { events, more, loading, error, filters, load, resetFilters, exportUrl };
});
