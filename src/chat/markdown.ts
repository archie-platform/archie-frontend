import type { Element, ElementContent, Root, RootContent } from "hast";
import remarkGfm from "remark-gfm";
import remarkParse from "remark-parse";
import remarkRehype from "remark-rehype";
import { unified } from "unified";

/**
 * Model-written Markdown (GitHub flavoured) parsed into an HTML syntax tree
 * that ChatMarkdown renders as Vue nodes. Raw HTML in the source is dropped,
 * and links and images keep only safe URLs.
 */
const processor = unified().use(remarkParse).use(remarkGfm).use(remarkRehype);

const SAFE_HREF = /^(?:https?:\/\/|\/(?!\/)|#)/i;
// Images render only from same-origin paths and inline data: a remote image
// URL is a data-exfil sink, and /\ or // makes the browser treat the rest as
// a host, so both slash forms after the leading / are rejected too.
const SAFE_SRC = /^(?:\/(?![/\\])|data:image\/)/i;

export function parseMarkdown(text: string | null | undefined): Root {
  const tree = processor.runSync(processor.parse(text ?? "")) as Root;
  tree.children = clean(tree.children) as RootContent[];
  return tree;
}

function clean(nodes: Array<RootContent | ElementContent>): ElementContent[] {
  const out: ElementContent[] = [];
  for (const node of nodes) {
    if (node.type === "text") {
      out.push(node);
    } else if (node.type === "element") {
      const kept = safeElement(node);
      if (!kept) continue;
      if (kept !== node) {
        out.push(...clean(kept.children));
        continue;
      }
      node.children = clean(node.children);
      out.push(node);
    }
  }
  return out;
}

// safeElement returns the element, null to drop it, or a wrapper whose
// children replace a link with an unsafe URL.
function safeElement(node: Element): Element | null {
  if (node.tagName === "img") {
    return SAFE_SRC.test(String(node.properties.src ?? "")) ? node : null;
  }
  if (node.tagName === "a" && !SAFE_HREF.test(String(node.properties.href ?? ""))) {
    return { ...node, tagName: "span", properties: {} };
  }
  return node;
}
