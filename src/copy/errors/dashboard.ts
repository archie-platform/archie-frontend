// Failure copy for the dashboard's own page.
export const dashboard = {
  page: {
    unresponsive: (detail: string) => `Archie is not responding: ${detail}`,
  },
} as const;
