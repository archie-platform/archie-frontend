/** One web conversation, as GET /api/chat/sessions lists it. */
export interface ChatSession {
  session_id: string;
  title?: string;
  created_at?: string;
}

/**
 * A tool the assistant called, or a page it opened. A recorded turn and a live
 * `tool` frame carry the same fields; a `navigate` frame carries only `path`
 * and `label` and renders as a link instead of a tool line.
 */
export interface ChatToolCall {
  name?: string;
  parameters?: string;
  /** The tool's output, or its error when `failed` is set. */
  text?: string;
  failed?: boolean;
  duration_ms?: number;
  /** Runes of reply text before the call: where in the reply it happened. */
  text_offset?: number;
  path?: string;
  label?: string;
}

/** An action a turn held for approval. */
export interface ChatAsk {
  id: string;
  prompt: string;
  detail?: string;
}

/** One message in the transcript, from either side. */
export interface ChatMessage {
  from: "web" | "assistant";
  text: string;
  message_id?: string;
  tool_calls?: ChatToolCall[];
  /** A reply standing in for a turn that failed; the bubble shows it as an error. */
  error?: boolean;
  /** Actions the turn held for approval that nobody has answered yet. */
  approvals?: ChatAsk[];
}

/** A turn in flight: what it shows so far, and the text to resend if it fails. */
export interface StreamingTurn {
  text: string;
  tools: ChatToolCall[];
  /** The model's thinking so far, streamed on `reasoning` frames. */
  reasoning: string;
  approvals: ChatAsk[];
  /** The text sent, for Retry; absent when the turn cannot be retried. */
  retryText?: string;
  isError: boolean;
  /** The operator stopped the turn; it is finished, not in flight. */
  stopped: boolean;
}
