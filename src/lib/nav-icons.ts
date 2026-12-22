import { Blocks, Building2, FileCheck2, LayoutDashboard, ListChecks, Play, Server, Shield, ShieldCheck, SlidersHorizontal, TriangleAlert, Workflow, Zap, type LucideIcon } from "@lucide/vue";

export const navIcons: Record<string, LucideIcon> = {
  "/": LayoutDashboard,
  "/tasks": ListChecks,
  "/runs": Play,
  "/alerts": TriangleAlert,
  "/proposals": FileCheck2,
  "/workflows": Workflow,
  "/events": Zap,
  "/controls": ShieldCheck,
  "/controls/guards": Shield,
  "/controls/action-types": SlidersHorizontal,
  "/org": Building2,
  "/settings": Server,
  "/settings/extensions": Blocks,
};
