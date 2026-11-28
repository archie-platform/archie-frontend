import { errors } from "@/copy/errors";
import type { ChatTurnRecord } from "@/lib/api";
import type { ChatAsk, ChatMessage, ChatToolCall } from "./types";

/** The turns as the transcript shows them: each message, then its reply. */
export function transcriptOf(turns: ChatTurnRecord[]): ChatMessage[] {
  return turns.flatMap((turn): ChatMessage[] => [promptOf(turn), replyOf(turn)]);
}

export function promptOf(turn: ChatTurnRecord): ChatMessage {
  return { from: "web", text: turn.text, message_id: `${turn.id}:in` };
}

function replyOf(turn: ChatTurnRecord): ChatMessage {
  const end = Array.from(turn.reply).length;
  const settled = new Map(turn.actions.map((a) => [a.request_id, a]));
  const tools: ChatToolCall[] = [
    ...turn.tool_calls,
    // Opened pages and answered approvals carry no offset, so they follow the reply.
    ...turn.navigate.map((n) => ({ ...n, text_offset: end })),
    ...turn.approvals.flatMap((a) => {
      const done = settled.get(a.request_id);
      if (!done) return [];
      return [{
        name: a.action,
        text: done.result ? `${done.state}: ${done.result}` : done.state,
        failed: !["approved", "running", "succeeded"].includes(done.state),
        text_offset: end,
      }];
    }),
  ];
  const message: ChatMessage = {
    from: "assistant",
    message_id: `${turn.id}:out`,
    text: turn.reply,
    tool_calls: tools,
    approvals: turn.approvals.filter((a) => !settled.has(a.request_id)).map(askOf),
  };
  if (turn.state === "failed") {
    return { ...message, text: turn.reply || turn.error || errors.chat.turn.failed, error: !turn.reply };
  }
  if (turn.state === "cancelled") return { ...message, text: turn.reply || "Stopped before replying." };
  return message;
}

export function askOf(a: { request_id?: string; action?: string; summary?: string }): ChatAsk {
  return { id: a.request_id ?? "", prompt: a.action ?? "", detail: a.summary };
}
