/**
 * What the sidebars list, in reading order.
 *
 * The paths are hand-picked but the pages they name are not: a page that is
 * removed leaves its entry here pointing at nothing, so a test checks every
 * path against the page catalogue the router generates.
 */
import type { NavSpec } from "./nav-tree";

/** The main sidebar: operations, automation, governance and administration. */
export const specs: NavSpec[] = [
  {
    kind: "group",
    label: "Operations",
    sections: [{ paths: ["/", "/runs", "/alerts", "/proposals"] }],
  },
  {
    kind: "group",
    label: "Automation",
    sections: [{ paths: ["/workflows", "/events"] }],
  },
  {
    kind: "group",
    label: "Governance",
    sections: [{ paths: ["/controls", "/controls/guards", "/controls/action-types"] }],
  },
  {
    kind: "group",
    label: "Administration",
    sections: [{ paths: ["/org", "/settings"] }],
  },
];

/** The Organisation sidebar, grouped by what is being configured. */
export const orgSpecs: NavSpec[] = [
  { kind: "link", path: "/org", label: "Overview" },
  {
    kind: "group",
    label: "Org settings",
    sections: [
      {
        label: "People & access",
        paths: ["/org/members", "/org/approvals", "/org/workspaces", "/org/policies", "/org/decisions", "/org/audit"],
      },
      {
        label: "Agents",
        paths: ["/org/instructions"],
      },
    ],
  },
];

/** The Instance sidebar: infrastructure and instance limits an administrator
 * controls. Organisation resources are not listed here. */
export const settings: NavSpec = {
  kind: "group",
  label: "Instance",
  sections: [
    {
      label: "Models & prompts",
      paths: ["/settings/models", "/settings/memory"],
    },
    {
      label: "Connections & channels",
      paths: [
        "/settings/extensions",
        "/settings/extensions/marketplace",
        "/settings/extensions/packages",
        "/settings/secret-engines",
        "/settings/credentials",
      ],
    },
    { paths: ["/settings/status", "/settings/organisations", "/settings/authentication", "/settings/bundles"] },
  ],
};

/**
 * The Extensions pages, in the order the Instance surfaces group them under
 * their own "Extensions" label (the sidebar accordion and the breadcrumb
 * switcher's submenu). Labels come from each page's route meta, so this list
 * names only addresses.
 */
export const extensionPaths = [
  "/settings/extensions",
  "/settings/extensions/marketplace",
  "/settings/extensions/packages",
] as const;

/** Reached from elsewhere, and by Jump to, but not from a sidebar. */
export const unlisted = ["/account", "/account/appearance", "/memory"];

/** navPaths lists every address the sidebars and Jump to can name. */
export function navPaths(): string[] {
  const out: string[] = [];
  for (const spec of [...specs, ...orgSpecs, settings]) {
    if (spec.kind === "link") out.push(spec.path);
    else for (const section of spec.sections) out.push(...section.paths);
  }
  out.push(...unlisted);
  return out;
}
