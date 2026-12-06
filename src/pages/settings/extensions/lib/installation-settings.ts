import type { PackageView, SettingField } from "@/lib/api";

/** Pick the exact accepted version whose schema the new installation will use. */
export function acceptedInstallationSettings(
  pkg: Pick<PackageView, "default_version" | "versions"> | undefined,
  selectedVersion: string,
): { version?: string; schema: SettingField[] } {
  if (!pkg) return { schema: [] };
  const accepted = (pkg.versions ?? []).filter((item) => !!item.accepted);
  const selected = (selectedVersion && accepted.find((item) => item.version === selectedVersion))
    || (!selectedVersion && accepted.find((item) => item.version === pkg.default_version))
    || accepted[0];
  if (!selected) return { schema: [] };
  return {
    version: !selectedVersion && selected.version === pkg.default_version ? undefined : selected.version,
    schema: selected.settings ?? [],
  };
}
