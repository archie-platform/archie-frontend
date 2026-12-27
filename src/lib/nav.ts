import { routes } from "@/router";
import { hiddenRoutes, type CapabilitySections } from "./capabilities";
import {
  buildNav,
  flattenRoutes,
  type NavEntry,
  type NavNode,
  type NavRouteNode,
} from "./nav-tree";
import { extensionPaths, orgSpecs, settings, specs, unlisted } from "./nav-specs";

export type { NavEntry,   NavNode } from "./nav-tree";
export { currentNavPath, pageNavPath, pathIsOrUnder } from "./nav-tree";

const table = flattenRoutes(routes as NavRouteNode[]);

/** hiddenPaths lists the routes this composition cannot back. */
export function hiddenPaths(sections: CapabilitySections | null): string[] {
  return hiddenRoutes(sections, table);
}

export function navTree(hidden: string[] = []): NavNode[] {
  return buildNav(table, specs, hidden).tree;
}

/** navEntries lists every destination Jump to can reach. */
export function navEntries(hidden: string[] = []) {
  return buildNav(table, [...specs, ...orgSpecs, settings], hidden, unlisted)
    .jumpTargets;
}

/** orgNav is the Organisation sidebar; its first section labels its items. */
export function orgNav(hidden: string[] = []) {
  return buildNav(table, orgSpecs, hidden).jumpTargets;
}

/** settingsNav is the Instance Configuration sidebar; each section labels its first item. */
export function settingsNav(hidden: string[] = []) {
  const nodes = buildNav(table, [settings], hidden).tree;
  const group = nodes.find((node) => node.kind === "group");
  return group?.kind === "group" ? group.items : [];
}

/** extensionsNav is the Extensions group the Instance Configuration surfaces show under
 * their own label, in extensionPaths order, each page wearing its route's
 * label. */
export function extensionsNav(hidden: string[] = []): NavEntry[] {
  const items = settingsNav(hidden);
  return extensionPaths
    .map((path) => items.find((item) => item.path === path))
    .filter((item): item is NavEntry => item !== undefined);
}

/** instanceNav is the Instance Configuration list without the Extensions pages, which the
 * surfaces group under the Extensions label instead. */
export function instanceNav(hidden: string[] = []): NavEntry[] {
  const extensions = new Set<string>(extensionPaths);
  return settingsNav(hidden).filter((item) => !extensions.has(item.path));
}

/**
 * activeNavPath maps the current route onto the nav entry that should read as
 * current, so /tasks/42 keeps Tasks lit rather than lighting nothing.
 */
export function activeNavPath(path: string): string {
  const route = table.find((r) => r.path === path);
  const navPath = route?.meta?.navPath;
  if (typeof navPath === "string") return navPath;
  return path;
}
