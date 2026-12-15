import { defineStore } from "pinia";
import { ref } from "vue";

import { errors } from "@/copy/errors";
import { api, describeError, type CatalogueEntry, type CatalogueInstallInput, type CatalogueSourceView, type Extension, type Grants, type GrantsInput, type InstallationInput, type InstallationUpdate, type PackageView, type SettingField } from "@/lib/api";

export type { CatalogueEntry, CatalogueVersion, Extension, PackageVersion, PackageView } from "@/lib/api";
/** One setting a package declares. */
export type ExtensionSettingSpec = SettingField;

/** The grants an extension record names, as "kind: value" lines. */
export function grants(g: Grants | null | undefined): string[] {
  if (!g) return [];
  const egress = g.egress ?? [];
  const env = g.env ?? [];
  const credentials = g.credentials ?? [];
  const lines = [
    ...egress.map((host) => (host === "*" ? "network: any host" : `egress: ${host}`)),
    ...env.map((name) => `env: ${name}`),
    ...credentials.map((slot) => `credential: ${slot}`),
  ];
  // An extension that declares no egress hosts runs on the host's network.
  return egress.length ? lines : ["network: unrestricted", ...lines];
}

/** What an extension needs from the operator next. */
export function stage(extension: Extension): "accept" | "disabled" | "enabled" {
  if (extension.managed && !extension.accepted) return "accept";
  return extension.enabled ? "enabled" : "disabled";
}

/** An installation's current configuration as an update body, so a change to
 * one field keeps the rest, including a pinned version. */
export function installationBody(extension: Extension): InstallationUpdate {
  return {
    settings: extension.settings,
    egress: extension.egress,
    credentials: extension.credentials,
    url: extension.url ?? "",
    // The installed view keeps tools opaque; the server accepted them as declared.
    tools: (extension.tools ?? []) as InstallationUpdate["tools"],
    enabled: !!extension.enabled,
    version: extension.version_pinned ? extension.version : undefined,
  };
}

export const useExtensionsStore = defineStore("extensions", () => {
  const extensions = ref<Extension[]>([]);
  const packages = ref<PackageView[]>([]);
  const catalogue = ref<CatalogueEntry[]>([]);
  const source = ref<CatalogueSourceView>({ configured: false, default: false });
  const catalogueError = ref("");
  const catalogueLoaded = ref(false);
  const installedError = ref("");
  const installedLoading = ref(true);
  const packagesError = ref("");
  // A failed write, shown in the dialog that made it rather than where a list
  // is read.
  const actionError = ref("");
  const busy = ref("");
  async function loadInstalled(): Promise<void> {
    installedLoading.value = true;
    try {
      extensions.value = await api.allExtensions();
      installedError.value = "";
    } catch (cause) {
      installedError.value = describeError(cause, errors.common.unknown);
    } finally {
      installedLoading.value = false;
    }
  }

  async function loadPackages(): Promise<void> {
    try {
      packages.value = await api.packages();
      packagesError.value = "";
    } catch (cause) {
      packagesError.value = describeError(cause, errors.common.unknown);
    }
  }

  async function loadSource(): Promise<void> {
    try {
      source.value = await api.catalogueSource();
    } catch {
      source.value = { configured: false, default: false };
    }
  }

  // The catalogue is remote; its failure leaves the installed list usable.
  async function loadCatalogue(): Promise<void> {
    try {
      catalogue.value = await api.catalogue();
      catalogueError.value = "";
    } catch (cause) {
      catalogueError.value = describeError(cause, errors.common.unknown);
    } finally {
      catalogueLoaded.value = true;
    }
  }

  async function load(): Promise<void> {
    await Promise.all([loadInstalled(), loadPackages(), loadSource(), loadCatalogue()]);
  }

  async function mutate(key: string, action: () => Promise<unknown>): Promise<boolean> {
    busy.value = key;
    actionError.value = "";
    try {
      await action();
      // The catalogue is remote: a page that never showed it doesn't pay for it.
      await Promise.all([loadInstalled(), loadPackages(), loadSource(), catalogueLoaded.value ? loadCatalogue() : Promise.resolve()]);
      return true;
    } catch (cause) {
      actionError.value = describeError(cause, errors.common.unknown);
      return false;
    } finally {
      busy.value = "";
    }
  }

  return {
    extensions,
    packages,
    catalogue,
    source,
    catalogueLoaded,
    catalogueError,
    installedError,
    installedLoading,
    packagesError,
    actionError,
    busy,
    load,
    loadCatalogue,
    loadInstalled,
    loadPackages,
    loadSource,
    createInstallation: (body: InstallationInput) => mutate("new-installation", () => api.createInstallation(body)),
    updateInstallation: (id: string, body: InstallationUpdate) => mutate(id, () => api.updateInstallation(id, body)),
    removeInstallation: (id: string) => mutate(id, () => api.removeInstallation(id)),
    overrideInstallation: (id: string, scope: "org" | "person", off: boolean) => mutate(id, () => api.putInstallationOverride(id, scope, off)),
    installFromCatalogue: (name: string, body: CatalogueInstallInput) => mutate(name, () => api.installCatalogue(name, body)),
    registerVersion: (name: string, version?: string) => mutate(name, () => api.registerPackageVersion(name, version)),
    acceptVersion: (name: string, version: string, body?: GrantsInput) => mutate(name, () => api.acceptPackageVersion(name, version, body)),
    setDefaultVersion: (name: string, version: string) => mutate(name, () => api.setPackageDefaultVersion(name, version)),
    removeVersion: (name: string, version: string) => mutate(name, () => api.removePackageVersion(name, version)),
    setUpdatePolicy: (name: string, policy: "manual" | "auto") => mutate(name, () => api.setPackageUpdatePolicy(name, policy)),
    setEnabled: (extension: Extension, enabled: boolean) =>
      mutate(extension.id, () => api.updateInstallation(extension.id, { ...installationBody(extension), enabled })),
    saveSettings: (extension: Extension, settings: Record<string, string>) =>
      mutate(extension.id, () => api.updateInstallation(extension.id, { ...installationBody(extension), settings })),
    remove: (name: string) => mutate(name, () => api.removePackage(name)),
    saveSource: (location: string, publicKey: string) => mutate("source", () => api.putCatalogueSource({ location, public_key: publicKey })),
    resetSource: () => mutate("source", api.resetCatalogueSource),
  };
});
