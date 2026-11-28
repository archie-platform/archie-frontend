import type { CatalogueEntry } from "@/lib/api";

/** Selects a version that exists in the current catalogue snapshot. */
export function previewVersion(entry: Pick<CatalogueEntry, "default_version" | "latest" | "versions">): string {
  const offered = new Set(entry.versions.map((item) => item.version));
  if (entry.default_version && offered.has(entry.default_version)) return entry.default_version;
  if (offered.has(entry.latest)) return entry.latest;
  return entry.versions[0]?.version ?? "";
}
