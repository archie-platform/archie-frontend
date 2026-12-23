export const common = {
  sessionExpired: "Your session expired. Sign in again.",
  unresponsive: "Archie is not responding",
  /* A status with no reason attached came from a proxy or upstream rather than
   * the backend itself. */
  unavailable: "Service unavailable. Try again shortly.",
  noReason: (status: number) => `The server answered ${status} without saying why.`,
  network: "Archie can't be reached. Check your connection and try again.",
  actionFailed: "Action failed",
  unknown: "Something went wrong.",
} as const;
