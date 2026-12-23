export const app = {
  unreachable: "Service unavailable",
  notAnswering: "Archie isn't answering, which usually means it is restarting.",
  retrying: "Retrying…",
  reconnectingIn: (seconds: number) => `Reconnecting in ${seconds}s…`,
  reconnectingNow: "Reconnecting…",
} as const;
