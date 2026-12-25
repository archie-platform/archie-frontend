import assert from "node:assert/strict";
import test from "node:test";

import { buildNav, currentNavPath, flattenRoutes, pageNavPath, pathIsOrUnder, type NavRoute, type NavSpec } from "../src/lib/nav-tree.ts";

const table: NavRoute[] = [
  { path: "/", meta: { label: "Dashboard" } },
  { path: "/tasks", meta: { label: "Tasks" } },
  { path: "/settings/models", meta: { label: "Models" } },
  { path: "/settings/skills", meta: { label: "Skills" } },
  { path: "/settings/channels", meta: { label: "Channels" } },
  { path: "/logs", meta: { label: "Logs" } },
];

const specs: NavSpec[] = [
  { kind: "link", path: "/" },
  { kind: "link", path: "/tasks" },
  {
    kind: "group",
    label: "Settings",
    sections: [
      { label: "Agents", paths: ["/settings/models", "/settings/skills"] },
      { label: "Integrations", paths: ["/settings/channels"] },
    ],
  },
];

test("each settings section labels its first visible item", () => {
  const nav = buildNav(table, specs, ["/settings/models"]);
  const group = nav.tree.find((n) => n.kind === "group");
  assert.ok(group && group.kind === "group");
  assert.deepEqual(
    group.items.map((i) => [i.path, i.dividerBefore]),
    [
      ["/settings/skills", "Agents"],
      ["/settings/channels", "Integrations"],
    ],
  );
});

test("a section with every item hidden leaves no label behind", () => {
  const nav = buildNav(table, specs, ["/settings/models", "/settings/skills"]);
  const group = nav.tree.find((n) => n.kind === "group");
  assert.ok(group && group.kind === "group");
  assert.deepEqual(
    group.items.map((i) => [i.path, i.dividerBefore]),
    [["/settings/channels", "Integrations"]],
  );
});

test("a group with every item hidden is dropped", () => {
  const nav = buildNav(table, specs, [
    "/settings/models",
    "/settings/skills",
    "/settings/channels",
  ]);
  assert.deepEqual(
    nav.tree.map((n) => (n.kind === "link" ? n.entry.path : n.label)),
    ["/", "/tasks"],
  );
});

test("jump targets add unlisted pages to what the bar reaches", () => {
  const nav = buildNav(table, specs, [], ["/logs"]);
  assert.deepEqual(
    nav.jumpTargets.map((e) => e.path),
    ["/", "/tasks", "/settings/models", "/settings/skills", "/settings/channels", "/logs"],
  );
  assert.deepEqual(buildNav(table, specs, ["/logs"], ["/logs"]).jumpTargets.map((e) => e.path).includes("/logs"), false);
});

test("jump targets skip a route that only redirects, but the tree keeps it", () => {
  const redirectTable: NavRoute[] = [
    { path: "/settings", redirect: "/settings/models", meta: { label: "Instance" } },
    { path: "/settings/models", meta: { label: "Models" } },
  ];
  const redirectSpecs: NavSpec[] = [
    { kind: "group", label: "Instance", sections: [{ paths: ["/settings", "/settings/models"] }] },
  ];
  const nav = buildNav(redirectTable, redirectSpecs);
  assert.deepEqual(nav.jumpTargets.map((e) => e.path), ["/settings/models"]);
  const group = nav.tree.find((n) => n.kind === "group");
  assert.ok(group && group.kind === "group");
  assert.deepEqual(group.items.map((i) => i.path), ["/settings", "/settings/models"]);
});

test("a spec naming a missing route fails loudly", () => {
  assert.throws(() => buildNav(table, [{ kind: "link", path: "/nope" }]), /\/nope/);
});

test("a nav spec names the address the browser visits, not the child's own path", () => {
  const flat = flattenRoutes([
    {
      path: "/org",
      children: [
        { path: "", meta: { label: "Overview" } },
        { path: "agents", meta: { label: "Agents" } },
        {
          path: "settings/keys",
          children: [{ path: "new", meta: { label: "New" } }],
        },
      ],
    },
    { path: "/absolute", children: [{ path: "/absolute/child" }] },
  ]);
  assert.deepEqual(
    flat.map((r) => r.path),
    ["/org", "/org/agents", "/org/settings/keys", "/org/settings/keys/new", "/absolute", "/absolute/child"],
  );
});

test("a link spec may label the entry differently from the route", () => {
  const nav = buildNav(table, [{ kind: "link", path: "/", label: "Home" }]);
  assert.deepEqual(
    nav.tree.map((n) => (n.kind === "link" ? n.entry.label : n.label)),
    ["Home"],
  );
});

test("an unlabelled section marks its first item with an empty divider", () => {
  const nav = buildNav(table, [
    {
      kind: "group",
      label: "Settings",
      sections: [
        { label: "Agents", paths: ["/settings/models"] },
        { paths: ["/logs"] },
      ],
    },
  ]);
  const group = nav.tree[0];
  assert.ok(group && group.kind === "group");
  assert.deepEqual(
    group.items.map((i) => [i.path, i.dividerBefore]),
    [
      ["/settings/models", "Agents"],
      ["/logs", ""],
    ],
  );
});

// Guards issue #54: a section tab matched only its exact route, so pages
// beneath it (/settings/extensions/packages) deselected every tab. Matching is
// prefix-based on path segments, so a sibling that merely shares a prefix
// ("/settings/extensions-old") still does not match.
test("a section tab stays selected on pages beneath it", () => {
  const cases: [path: string, navPath: string, want: boolean][] = [
    ["/settings/extensions", "/settings/extensions", true],
    ["/settings/extensions/packages", "/settings/extensions", true],
    ["/settings/extensions/marketplace", "/settings/extensions", true],
    ["/settings/models", "/settings/extensions", false],
    ["/settings/extensions-old", "/settings/extensions", false],
    ["/settings", "/settings/extensions", false],
    ["/", "/", true],
    ["/runs", "/", false],
  ];
  for (const [path, navPath, want] of cases) {
    assert.equal(pathIsOrUnder(path, navPath), want, `${path} vs ${navPath}`);
  }
});

// Guards the Organisation and Instance strips announcing two current pages:
// /org/members lit Overview (`/org`) and Members at once.
test("only the deepest matching entry is the current page", () => {
  const orgItems = ["/org", "/org/members", "/org/audit"];
  const cases: [path: string, paths: string[], want: string][] = [
    ["/org/members", orgItems, "/org/members"],
    ["/org/audit", orgItems, "/org/audit"],
    ["/org", orgItems, "/org"],
    ["/org/members/42", orgItems, "/org/members"],
    ["/settings/extensions/marketplace", ["/settings/extensions/packages", "/settings/extensions/marketplace"], "/settings/extensions/marketplace"],
    ["/account", orgItems, ""],
  ];
  for (const [path, paths, want] of cases) {
    assert.equal(currentNavPath(path, paths), want, `${path} among ${paths.join(", ")}`);
  }
});

// A section stays highlighted on every page inside it, but only the link that
// is the page claims aria-current: /org/members is in the config strip, so the
// sidebar's Organisation link must not also say it is the current page.
test("only a link that is the page claims to be the current page", () => {
  const sidebar = ["/", "/org", "/settings", "/runs", "/controls/guards"];
  const cases: [name: string, path: string, detailOf: string, want: string][] = [
    ["the page itself", "/org", "", "/org"],
    ["a section's member page", "/org/members", "", ""],
    ["a detail of an entry", "/runs/d9042bd", "/runs", "/runs"],
    ["a detail of a member of a section", "/org/members/42", "", ""],
    ["an entry the sidebar does not carry", "/settings/models", "", ""],
    ["the root", "/", "", "/"],
  ];
  for (const [name, path, detailOf, want] of cases) {
    assert.equal(pageNavPath(path, sidebar, detailOf), want, name);
  }
});

// Guards the sidebar showing "/runs" instead of "Runs": file-based routing
// wraps a folder's index page in a parent route that carries no meta.
test("a metaless folder route merges with its index page", () => {
  const flat = flattenRoutes([
    {
      path: "/runs",
      children: [
        { path: "", meta: { label: "Runs", description: "All runs" } },
        { path: ":id", meta: { label: "Run" } },
      ],
    },
  ]);
  const runs = flat.filter((r) => r.path === "/runs");
  assert.equal(runs.length, 1);
  assert.equal(runs[0].meta?.label, "Runs");
});
