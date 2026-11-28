import { useAppearanceStore } from "@/stores/appearance";
import type { ChatSession } from "./types";

// One formatter per zone, cached: the zone chosen under Appearance is applied
// here like Timestamp applies it, not the browser's zone.
const startedCache = new Map<string, Intl.DateTimeFormat>();
function started(zone: string): Intl.DateTimeFormat {
  const cached = startedCache.get(zone);
  if (cached) return cached;
  const format = new Intl.DateTimeFormat(undefined, {
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
    ...(zone ? { timeZone: zone } : {}),
  });
  startedCache.set(zone, format);
  return format;
}

// An untitled conversation is named by when it began, which tells two apart
// where a raw id cannot.
export function sessionTitle(session: ChatSession): string {
  if (session.title) return session.title;
  return session.created_at
    ? started(useAppearanceStore().timeZone).format(new Date(session.created_at))
    : "New chat";
}
