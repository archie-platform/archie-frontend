/**
 * The browser tab's title for the page on screen.
 *
 * The router is still at its start location until it has resolved the address
 * the browser opened, and that location carries no page label. Writing the
 * title then reads as a missing page for as long as the resolution takes, so an
 * unresolved route writes no title at all and the tab keeps the one the served
 * page came with.
 */
export function pageTitle(
  resolved: boolean,
  label: string,
  scope: string,
  instance: string,
  missing: string,
): string {
  if (!resolved) return "";
  return [label || missing, scope, "Archie", instance].filter(Boolean).join(" | ");
}
