import { errors } from "@/copy/errors";
import { api } from "@/lib/api";
import type { ChatToolCall } from "./types";

/**
 * One `data: {...}` frame of a turn's event stream. A `tool` frame carries a
 * ChatToolCall, a `navigate` frame its path and label, and an `approval` frame
 * the held action.
 */
export interface ChatStreamFrame extends ChatToolCall {
  seq?: number;
  type?: string;
  request_id?: string;
  action?: string;
  summary?: string;
}

const TERMINAL = new Set(["done", "error", "cancelled"]);

/**
 * Reads a turn's recorded events from the server-sent stream until it ends,
 * passing each frame to onFrame. Resolves with the terminal frame: done, error
 * or cancelled. A stream that closes before a terminal frame is a failure.
 */
export async function readTurn(
  turnID: string,
  signal: AbortSignal | undefined,
  onFrame: (frame: ChatStreamFrame) => void,
  onBytes: () => void = () => {},
): Promise<ChatStreamFrame> {
  const response = await api.chatTurnEvents(turnID, 0, { signal });
  if (!response.body) throw new Error(errors.chat.stream.noBody);
  const reader = response.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  for (;;) {
    const { value, done } = await reader.read();
    if (!done) onBytes();
    buffer += decoder.decode(value ?? new Uint8Array(), { stream: !done });
    const chunks = buffer.split("\n\n");
    buffer = chunks.pop() ?? "";
    for (const chunk of chunks) {
      const line = chunk.split("\n").find((part) => part.startsWith("data: "));
      if (!line) continue;
      const frame = JSON.parse(line.slice(6)) as ChatStreamFrame;
      onFrame(frame);
      if (frame.type && TERMINAL.has(frame.type)) {
        await reader.cancel().catch(() => {});
        return frame;
      }
    }
    if (done) throw new Error(errors.chat.stream.endedEarly);
  }
}
