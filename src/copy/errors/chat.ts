// Failure copy for the chat panel. Detail values are the caught error's own
// text, passed through describeError at the call site.
export const chat = {
  ask: {
    answer: "Could not send the answer",
  },
  session: {
    unavailable: "Chat unavailable",
    loadMessages: "Could not load session messages",
    refreshList: (detail: string) => `Could not refresh the session list: ${detail}`,
    rename: "Could not rename the conversation",
    delete: "Could not delete the conversation",
    nothingToCopy: "Nothing to copy",
    copyFailed: (detail: string) => `Not copied: ${detail}`,
    clipboardUnavailable: "clipboard unavailable",
  },
  turn: {
    // The server sends a sentence the reader can act on; this is for a failure
    // that never reached it, such as a dropped connection.
    failed: "Archie couldn't reply. Try again in a moment.",
    failedStatus: "Error. Retry available.",
    stop: (detail: string) => `Could not stop the turn: ${detail}`,
  },
  stream: {
    noBody: "the chat stream returned no body",
    endedEarly: "chat stream ended before completion",
    timedOut: (detail: string) => `Archie stopped responding: no activity for ${detail}. Try again.`,
  },
} as const;
