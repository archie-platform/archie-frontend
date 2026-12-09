// Failure copy for the workflows folder: the editor, the run stages, triggers,
// and the transcript.
export const workflows = {
  bindingSave: {
    cannotSave: (blocker: string) => `Cannot save: ${blocker}`,
    inputRequired: (input: string) => `${input} is required`,
  },
  bindEvent: {
    formNotLoaded: "Couldn't load the bind form",
    eventsNotLoaded: "Couldn't load recent events",
    bindingsNotLoaded: "The bindings list did not load, so this edit cannot tell whether the mapping is shared. Retry the load first.",
    blocker: {
      pickSource: "pick a source",
      createSourceFirst: "create the source first",
      noEvent: (source: string) => `no event from ${source} yet to preview against`,
      bodyNotJson: "the picked event's body is not JSON",
    },
    problem: {
      repositoryUnresolved: "the repository path does not resolve",
      inputFailed: (input: string, reason: string) => `${input}: ${reason}`,
      inputType: (input: string, type: string, value: string) => `${input} is ${type}, but ${value} is not`,
    },
  },
  scheduleTrigger: {
    pickSchedule: "pick a schedule",
  },
  triggers: {
    notLoaded: "Couldn't load triggers",
  },
  runs: {
    stagesNotLoaded: "Couldn't load the run's stages",
  },
  editor: {
    restartFailed: (run: string, step: string, detail: string) => `Couldn't restart run #${run} from ${step}: ${detail}`,
    draftNotSaved: "Draft not saved. Your edit is still in the editor.",
    primitivesUnavailable: "Workflow primitives didn't load, so the reference panel is unavailable.",
    draftChangedElsewhere: "This draft changed in another tab or by Archie. Your edit is still in the editor.",
    draftNotRemoved: "Published, but the old draft wasn't removed. Discard it from the menu.",
    recentRunsNotLoaded: (detail: string) => `Could not load recent runs: ${detail}`,
    watchedStagesNotLoaded: (detail: string) => `Could not load the watched run's stages: ${detail}`,
  },
  page: {
    notEnabled: (id: string, detail: string) => `${id} not enabled: ${detail}`,
    notDisabled: (id: string, detail: string) => `${id} not disabled: ${detail}`,
    notDuplicated: (id: string, detail: string) => `${id} not duplicated: ${detail}`,
    saveFailed: "save failed",
  },
  history: {
    notLoaded: "Could not load history",
  },
  transcript: {
    notLoaded: "Could not load the transcript",
    stepFailed: (step: number, detail: string) => `Step ${step} failed: ${detail}`,
    tool: {
      failedToRun: "Failed to run",
      failedToRead: "Failed to read",
      gateFailed: "Gate failed",
    },
  },
  stepRun: {
    activityNotLoaded: "Could not load step activity",
    changesNotLoaded: "Could not load captured changes",
  },
} as const;
