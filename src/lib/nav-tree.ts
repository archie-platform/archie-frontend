export interface NavEntry {
  path: string;
  label: string;
  description: string;
  section?: string;
  dividerBefore?: string;
}

interface NavLink {
  kind: "link";
  entry: NavEntry;
}

interface NavGroup {
  kind: "group";
  label: string;
  items: NavEntry[];
}

export type NavNode = NavLink | NavGroup;

export interface NavRoute {
  path: string;
  /** Set on a route that only sends the operator elsewhere. The sidebars
   * render it as a section root, and Jump to skips it: it is not a
   * destination of its own. */
  redirect?: string;
  meta?: {
    label?: string;
    description?: string;
    section?: string;
  };
}

/** One route as the router declares it, children included. */
export interface NavRouteNode extends NavRoute {
  meta?: {
    label?: string;
    description?: string;
    section?: string;
    navPath?: string;
  };
  children?: NavRouteNode[];
}

/**
 * flattenRoutes resolves every route's address, parent before child. A nav
 * spec specifies the address the browser visits, so a relative child path is only
 * useful once joined to its parent; a child with an absolute path is taken as
 * written.
 */
export function flattenRoutes(
  list: NavRouteNode[],
  parent = "",
): NavRouteNode[] {
  return mergeSamePath(flatten(list, parent));
}

function flatten(list: NavRouteNode[], parent: string): NavRouteNode[] {
  return list.flatMap((route) => {
    const joined = route.path.startsWith("/")
      ? route.path
      : `${parent}/${route.path}`.replace(/\/+/g, "/");
    const path = joined.length > 1 ? joined.replace(/\/$/, "") : joined;
    return [{ ...route, path }, ...flatten(route.children ?? [], path)];
  });
}

// File-based routing wraps a folder's index page in a parent route with no
// meta of its own (runs/ holds index.vue and [id].vue), and a layout route
// shares its address with its index child. Both answer at one address, so
// they merge into one entry; the earlier route's fields win.
function mergeSamePath(routes: NavRouteNode[]): NavRouteNode[] {
  const byPath = new Map<string, NavRouteNode>();
  for (const route of routes) {
    const seen = byPath.get(route.path);
    byPath.set(
      route.path,
      seen ? { ...route, ...seen, meta: { ...route.meta, ...seen.meta } } : route,
    );
  }
  return [...byPath.values()];
}

export type NavSpec =
  | { kind: "link"; path: string; label?: string }
  | {
      kind: "group";
      label: string;
      sections: { label?: string; paths: string[] }[];
    };

/**
 * pathIsOrUnder reports whether path is the nav address itself or a page
 * beneath it, so a section stays selected on every route inside it:
 * /settings/extensions/packages keeps Extensions selected, not nothing.
 */
export function pathIsOrUnder(path: string, navPath: string): boolean {
  return path === navPath || path.startsWith(`${navPath}/`);
}

/**
 * pageNavPath is the one entry that is the page itself, for aria-current: the
 * link whose path the address equals, or, for a route that declares itself a
 * detail of an entry (its meta says nav: false and names the entry), that
 * entry. A page that lives inside a section without being its index is not the
 * section's link, so no link claims to be the current page: /org/members is
 * Members, and never also Overview.
 */
export function pageNavPath(path: string, paths: string[], detailOf = ""): string {
  if (paths.includes(path)) return path;
  return detailOf && paths.includes(detailOf) ? detailOf : "";
}

/**
 * currentNavPath is the one entry a strip marks as the page itself: /org/members
 * is Members, not also the Overview above it, so only one link claims
 * aria-current. An address with no entry of its own keeps its deepest section
 * current.
 */
export function currentNavPath(path: string, paths: string[]): string {
  return (
    paths
      .filter((navPath) => pathIsOrUnder(path, navPath))
      .sort((a, b) => b.length - a.length)[0] ?? ""
  );
}

/**
 * buildNav turns the specs into the bar, with the routes the serving
 * composition cannot back removed. A group whose every child is hidden is
 * dropped; each section's label moves to its first visible item. jumpTargets
 * is everything the bar reaches plus the unlisted pages, for the Jump to box.
 */
export function buildNav(
  table: NavRoute[],
  specs: NavSpec[],
  hidden: string[] = [],
  unlisted: string[] = [],
): { tree: NavNode[]; jumpTargets: NavEntry[] } {
  const entryFor = (path: string): NavEntry => {
    const route = table.find((r) => r.path === path);
    if (!route) throw new Error(`nav references ${path}, which is not a route`);
    return {
      path,
      label: route.meta?.label ?? path,
      description: route.meta?.description ?? "",
      section: route.meta?.section,
    };
  };
  const visible = (path: string) => !hidden.includes(path);

  const tree: NavNode[] = [];
  for (const spec of specs) {
    if (spec.kind === "link") {
      if (visible(spec.path)) {
        const entry = entryFor(spec.path);
        tree.push({
          kind: "link",
          entry: spec.label ? { ...entry, label: spec.label } : entry,
        });
      }
      continue;
    }
    const items = spec.sections.flatMap((section) =>
      section.paths
        .filter(visible)
        .map(entryFor)
        .map((entry, i) =>
          i === 0 ? { ...entry, dividerBefore: section.label ?? "" } : entry,
        ),
    );
    if (items.length > 0) tree.push({ kind: "group", label: spec.label, items });
  }

  const reached = tree.flatMap((node) =>
    node.kind === "link" ? [node.entry] : node.items,
  );
  const extra = unlisted.filter(visible).map(entryFor);
  // One destination appears once even when two specs name it: the main
  // sidebar and the Organisation strip both name /org, and Jump to should
  // offer it a single time, under the main sidebar's label. A route that only
  // redirects elsewhere is not a destination of its own either -- Jump to
  // already lists where it leads.
  const seen = new Set<string>();
  const jumpTargets = [...reached, ...extra].filter((entry) => {
    if (seen.has(entry.path)) return false;
    seen.add(entry.path);
    return !table.find((route) => route.path === entry.path)?.redirect;
  });
  return { tree, jumpTargets };
}
