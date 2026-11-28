import assert from "node:assert/strict";
import test from "node:test";

import type { Element, Root } from "hast";

import { parseMarkdown } from "../src/chat/markdown.ts";

function elements(tree: Root | Element, tag: string): Element[] {
  const found: Element[] = [];
  for (const child of tree.children) {
    if (child.type !== "element") continue;
    if (child.tagName === tag) found.push(child);
    found.push(...elements(child, tag));
  }
  return found;
}

// Guards the chat renderer against script URLs and remote images.
test("parseMarkdown keeps only safe URLs", () => {
  const cases = [
    { md: "[x](javascript:alert(1))", tag: "a", count: 0 },
    { md: "[x](https://example.com)", tag: "a", count: 1 },
    { md: "[x](//evil.example)", tag: "a", count: 0 },
    { md: "![x](javascript:alert(1))", tag: "img", count: 0 },
    { md: "![x](data:image/png;base64,AA==)", tag: "img", count: 1 },
    // Remote and remote-interpretable image URLs must not survive: the
    // browser would fetch them, leaking data in the query string (#2073).
    { md: "![x](https://evil.example/x.png?leak=1)", tag: "img", count: 0 },
    { md: "![x](http://evil.example/x.png)", tag: "img", count: 0 },
    { md: "![x](//evil.example/x.png)", tag: "img", count: 0 },
    // remark percent-encodes a backslash in a destination, so /\evil stays a
    // same-origin path (/%5C...); SAFE_SRC still rejects a literal /\ form.
    { md: "![x](/\\evil.example/x.png)", tag: "img", count: 1 },
    // Allowed controls: same-origin root-relative path and inline data image.
    { md: "![x](/img/chart.png)", tag: "img", count: 1 },
    { md: "<script>alert(1)</script>", tag: "script", count: 0 },
  ];
  for (const { md, tag, count } of cases) {
    assert.equal(elements(parseMarkdown(md), tag).length, count, md);
  }
});
