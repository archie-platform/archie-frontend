export const common = {
  sessionExpired: "Your session expired. Sign in again.",
  /* A status with no reason attached came from a proxy or upstream rather than
   * the backend itself. */
  unavailable: "Service unavailable. Try again shortly.",
  noReason: (status: number) => `Request failed (${status}).`,
  network: "Can't reach the server. Check your connection and try again.",
  actionFailed: "Action failed",
  unknown: "Something went wrong.",
} as const;
