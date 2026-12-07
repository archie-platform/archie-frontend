export const common = {
  sessionExpired: "Your session expired. Sign in again.",
  unresponsive: "Archie is not responding",
  /* A status with no reason attached is whatever sits in front of Archie
   * answering for it, which is what a restart looks like. */
  restarting: "Archie isn't answering, which usually means it is restarting. Reload in a moment.",
  noReason: (status: number) => `The server answered ${status} without saying why.`,
  network: "Archie can't be reached. Check your connection and try again.",
  actionFailed: "Action failed",
  unknown: "Something went wrong.",
} as const;
