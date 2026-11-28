export const org = {
  rename: {
    conflict: (name: string) => `The name is now “${name}”. Save again to replace it.`,
  },
} as const;
