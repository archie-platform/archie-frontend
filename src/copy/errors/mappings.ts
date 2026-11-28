// Failure copy for the mappings folder: the list, the form and the preview.
export const mappings = {
  draft: {
    payloadNotJson: "This capture's body is not valid JSON.",
  },
  preview: {
    noCapture: "Pick a captured event to preview against.",
  },
  actionError: {
    title: {
      sessionExpired: "Session expired",
      refused: "Archie refused that",
      incomplete: "Not ready to preview",
      unknown: "Archie could not complete that",
    },
  },
  form: {
    eventTypesNotLoaded: "Couldn't load event types",
    capturesNotLoaded: "Couldn't load captured events",
  },
} as const;
