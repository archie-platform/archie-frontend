import { Package, Workflow, Zap } from "@lucide/vue";
import type { Component } from "vue";

/** The server supplies each extension's group; these are its labels and icons. */
export const GROUPS: { id: string; label: string; icon: Component }[] = [
  { id: "platform", label: "Platform", icon: Package },
  { id: "integration", label: "Integrations", icon: Zap },
  { id: "agent", label: "Agent", icon: Workflow },
];
