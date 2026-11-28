export const channels = {
  agents: {
    unknown: (id: string) => `${id} (unknown)`,
  },
  status: {
    load: "Couldn't load channel status",
  },
} as const;
