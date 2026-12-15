// Which dashboard sections the serving process can actually back.
//
// From the UI cutover the dashboard is served by more than one composition,
// and a section with nothing behind it still answers -- an empty list, a
// "disabled" marker, a 501 -- which the browser cannot tell from a quiet
// deployment. GET /api/capabilities says which sections are backed here, and
// the nav drops the rest.

/** The `sections` map GET /api/capabilities returns.
 *
 * A section means the page is offered; it is not a nav gate for every key.
 * `organisations` is reported false while its page stays offered (writes are
 * refused), so never declare `section: "organisations"` in a page's meta:
 * hiddenRoutes would drop the page from the Instance strip. */
export type CapabilitySections = Record<string, boolean>;

/**
 * The route fields hiddenRoutes reads. The section lives under `meta` because
 * the route table is an untyped literal: internal/gateway's registry test
 * parses `const routes = [` and one route per line out of the source, so it
 * cannot carry a type annotation.
 */
export interface SectionedRoute {
  path: string;
  meta?: { section?: string; settings?: boolean };
}

// hiddenRoutes returns the paths whose section the server reported it cannot
// serve, or that the caller may not operate. An unreported section stays
// visible: a page that says "unavailable" is recoverable, a navigation entry
// that silently vanished is not, so an older server or a failed capabilities
// read shows everything.
//
// The Instance settings area belongs to the system org (`sections.settings`).
export function hiddenRoutes(
  sections: CapabilitySections | null | undefined,
  table: SectionedRoute[],
): string[] {
  if (!sections) return [];
  return table
    .filter(
      (r) =>
        (typeof r.meta?.section === "string" &&
          sections[r.meta.section] === false) ||
        (r.meta?.settings === true &&
          sections.settings === false),
    )
    .map((r) => r.path);
}
