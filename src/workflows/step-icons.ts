import {
  ArrowRightLeft,
  Bell,
  Bot,
  Box,
  ClipboardCheck,
  Clock,
  FileOutput,
  Flag,
  ListChecks,
  MessageSquare,
  ShieldCheck,
  Split,
  Workflow,
  Zap,
} from "@lucide/vue";
import type { Component } from "vue";

const PRIMITIVE_ICONS: Record<string, Component> = {
  agent: Bot,
  sandbox: Box,
  action: Zap,
  approval_wait: ShieldCheck,
  decide: Split,
  sleep: Clock,
  notify: Bell,
  send_message: MessageSquare,
  call_workflow: Workflow,
  handoff: ArrowRightLeft,
  approve_plan: ClipboardCheck,
  proposal_actions: ListChecks,
  finish: Flag,
  set_output: FileOutput,
};

/** The icon for a workflow primitive type. */
export function stepIcon(type: string): Component {
  return PRIMITIVE_ICONS[type] ?? Workflow;
}
