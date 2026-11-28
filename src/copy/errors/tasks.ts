// Failure copy for the task board, the run page and its panels.
export const tasks = {
  notes: {
    listUnreadable:
      "The task list could not be read, so the current status and operator controls are unavailable.",
    notInRecentList: (id: string) =>
      `Task ${id} is not in the recent tasks list, so its status and operator controls are unavailable.`,
  },
  panels: {
    noAnswer: "Archie did not answer.",
  },
  attemptConfig: {
    loadFailed: "Could not load this task's events",
  },
  // Shared by the stage rail and the attempts panel: both read the same request.
  attempts: {
    loadFailed: "Could not load this task's attempts",
  },
  debug: {
    loadFailed: "Could not load the stored record",
  },
  changedFiles: {
    loadFailed: "Could not load this attempt's changed files",
  },
  logs: {
    loadFailed: "Could not load this attempt's log.",
    pageFailed: "Could not load that page",
  },
  header: {
    attemptFailed: (attempt: number | null, stage?: string) =>
      `Attempt ${attempt} failed${stage ? ` during ${stage}` : ""}`,
    noErrorLine: "No error log line was recorded for this attempt.",
    jumpFailed: "Could not read this attempt’s error log.",
  },
  rowActions: {
    authRequired: "Authentication required",
    sessionExpired: "Dashboard authentication is required.",
    broken: (message: string) => `${message}. Try again, or check the daemon.`,
    unavailable: (label: string) => `${label} is unavailable`,
  },
} as const;
