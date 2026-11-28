import { agentTools, createAgent, type AgentAction, type AgentStep } from "@ui-sdk/vue/agent";

import type { WebMcpTool } from "./webmcp";

export type UiAgent = ReturnType<typeof createAgent>;

type ConfirmHandler = (
  step: AgentAction,
  context: { signal: AbortSignal },
) => boolean | Promise<boolean>;

let confirmHandler: ConfirmHandler | null = null;

/** Registers an operator confirmation handler for steps marked with data-agent-confirm. */
export function setUiAgentConfirmHandler(handler: ConfirmHandler | null): void {
  confirmHandler = handler;
}

/** Creates a @ui-sdk agent bridge that refuses unconfirmed data-agent-confirm steps. */
export function createUiAgent(allowConfirm?: ConfirmHandler): UiAgent {
  return createAgent({
    allow: (step, context) => {
      if (!step.confirm) return true;
      const handler = allowConfirm ?? confirmHandler;
      return handler ? handler(step, context) : false;
    },
  });
}

/**
 * Shared dashboard UI agent bridge. Instantiated at module load before the Vue
 * app mounts so every @ui-sdk component registers its contract as it mounts.
 */
export const uiAgent = createUiAgent();

function jsonEnvelope(value: unknown): { content: Array<{ type: "text"; text: string }> } {
  return { content: [{ type: "text", text: JSON.stringify(value, null, 2) }] };
}

/** Exposes @ui-sdk's snapshot, query, and act bridge as WebMCP tools. */
export function uiAgentWebMcpTools(agent: UiAgent = uiAgent): WebMcpTool[] {
  const byName = new Map(agentTools.map((tool) => [tool.name, tool]));
  const snapshotDef = byName.get("snapshot");
  const queryDef = byName.get("query");
  const actDef = byName.get("act");

  return [
    {
      name: "ui_snapshot",
      description:
        snapshotDef?.description ??
        "List the mounted @ui-sdk dashboard components, their state, and their bounded actions. Read-only.",
      inputSchema: (snapshotDef?.inputSchema as Record<string, unknown>) ?? {
        type: "object",
        properties: {},
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true, untrustedContentHint: true },
      execute: () => jsonEnvelope(agent.snapshot()),
    },
    {
      name: "ui_query",
      description:
        queryDef?.description ??
        "Find mounted @ui-sdk dashboard components or list items by label, text, or kind. Read-only.",
      inputSchema: (queryDef?.inputSchema as Record<string, unknown>) ?? {
        type: "object",
        properties: {
          text: { type: "string" },
          within: { type: "string" },
          kind: { type: "string" },
        },
        additionalProperties: false,
      },
      annotations: { readOnlyHint: true, untrustedContentHint: true },
      execute: async (input) =>
        jsonEnvelope(
          await agent.query({
            text: typeof input.text === "string" ? input.text : undefined,
            within: typeof input.within === "string" ? input.within : undefined,
            kind: typeof input.kind === "string" ? input.kind : undefined,
          }),
        ),
    },
    {
      name: "ui_act",
      description:
        actDef?.description ??
        "Run bounded actions on mounted @ui-sdk dashboard components in order. Steps marked for confirmation require operator approval.",
      inputSchema: (actDef?.inputSchema as Record<string, unknown>) ?? {
        type: "object",
        properties: {
          steps: {
            type: "array",
            items: {
              type: "object",
              properties: {
                ref: { type: "string" },
                action: { type: "string" },
                args: { type: "array" },
              },
              required: ["ref", "action"],
            },
          },
        },
        required: ["steps"],
        additionalProperties: false,
      },
      annotations: { readOnlyHint: false, consequentialHint: true },
      execute: async (input) => {
        if (!Array.isArray(input.steps)) {
          throw new Error("ui_act: steps must be an array");
        }
        return jsonEnvelope(await agent.act({ steps: input.steps as AgentStep[] }));
      },
    },
  ];
}
