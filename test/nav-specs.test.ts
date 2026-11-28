import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

import { navPaths } from "../src/lib/nav-specs.ts";

const pages: { path: string }[] = JSON.parse(
  readFileSync(new URL("../pages/pages.json", import.meta.url), "utf8"),
);

// Guards the regression #2121 shipped: the sidebars kept naming pages that were
// removed, and the first render of a nav entry with no route threw, leaving the
// dashboard blank. A page the catalogue does not list is one the router cannot
// open.
test("every destination the sidebars name is a page the dashboard serves", () => {
  const known = new Set(pages.map((page) => page.path));
  assert.deepEqual(
    navPaths().filter((path) => !known.has(path)),
    [],
    "the sidebars name addresses no page answers",
  );
});
