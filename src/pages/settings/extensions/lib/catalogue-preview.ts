import type { CatalogueEntry, CatalogueVersion } from "@/lib/api";

/** Selects a version that exists in the current catalogue snapshot. */
export function previewVersion(entry: Pick<CatalogueEntry, "default_version" | "latest" | "versions">): string {
  const versions = entry.versions ?? [];
  const offered = new Set(versions.map((item) => item.version));
  if (entry.default_version && offered.has(entry.default_version)) return entry.default_version;
  if (offered.has(entry.latest)) return entry.latest;
  return versions[0]?.version ?? "";
}

/** Orders two release versions; a pre-release sorts before its release. */
export function compareVersions(a: string, b: string): number {
  const [coreA = "", preA] = a.replace(/^v/, "").split("-", 2);
  const [coreB = "", preB] = b.replace(/^v/, "").split("-", 2);
  const partsA = coreA.split(".").map(Number);
  const partsB = coreB.split(".").map(Number);
  for (let i = 0; i < Math.max(partsA.length, partsB.length); i++) {
    const diff = (partsA[i] ?? 0) - (partsB[i] ?? 0);
    if (diff) return diff;
  }
  if (preA === preB) return 0;
  if (preA === undefined) return 1;
  if (preB === undefined) return -1;
  return preA < preB ? -1 : 1;
}

/** The versions after the default one, up to the latest, newest first, then the default itself. */
export function changeHistory(
  entry: Pick<CatalogueEntry, "default_version" | "latest" | "versions">,
): CatalogueVersion[] {
  const installed = entry.default_version;
  return (entry.versions ?? [])
    .filter(
      (item) =>
        compareVersions(item.version, entry.latest) <= 0 &&
        (!installed || compareVersions(item.version, installed) >= 0),
    )
    .sort((a, b) => compareVersions(b.version, a.version));
}
