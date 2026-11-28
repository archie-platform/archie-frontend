import type { Component } from "vue";

import CanvasLayout from "./CanvasLayout.vue";
import DefaultLayout from "./DefaultLayout.vue";
import OrgLayout from "./OrgLayout.vue";
import SettingsLayout from "./SettingsLayout.vue";

export type LayoutName = "default" | "settings" | "org" | "canvas";

const layouts: Record<LayoutName, Component> = {
  default: DefaultLayout,
  settings: SettingsLayout,
  org: OrgLayout,
  canvas: CanvasLayout,
};

/** Resolves a route's layout from meta.layout, falling back to scope flags and default. */
export function resolveLayout(meta: Record<string, unknown>): LayoutName {
  const explicit = meta.layout;
  if (typeof explicit === "string" && explicit in layouts) {
    return explicit as LayoutName;
  }
  if (meta.settings) return "settings";
  if (meta.org) return "org";
  return "default";
}

/** Returns the layout component wrapping the current page. */
export function layoutComponent(meta: Record<string, unknown>): Component {
  return layouts[resolveLayout(meta)];
}
