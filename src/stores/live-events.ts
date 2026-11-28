/** What a mounted view can re-read when the stream says it moved. A note says
 * what changed, never what it now says: one "work" frame covers a run and an
 * approval request both, because either moving is a reason to read both. */
export type LiveResource = "work" | "chat";

/** Map a stream frame's topic to the read it invalidates. */
export function resourcesForTopic(topic: string): LiveResource[] {
  switch (topic) {
    case "work":
    case "chat":
      return [topic];
    default:
      return [];
  }
}
