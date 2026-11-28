// Failure copy for the workflows folder: the editor, the run canvas, triggers,
// the transcript and YAML or branch validation.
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
  specList: {
    nameRequired: "A name is required.",
    nameTaken: (name: string) => `${name} is already declared.`,
  },
  runs: {
    stagesNotLoaded: "Couldn't load the run's stages",
  },
  editor: {
    restartFailed: (run: string, step: string, detail: string) => `Couldn't restart run #${run} from ${step}: ${detail}`,
    draftNotSaved: "Draft not saved. Your edit is still in the editor.",
    stepIdTaken: (id: string) => `Another step is already called ${id}.`,
    stepTypesUnavailable: "Step types didn't load, so steps can't be opened or checked.",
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
  edit: {
    readOnlyBranch: "Branches allow only read-only agents and workflow calls.",
    caseValue: "A case is the value it matches, without a slash.",
    branchName: "Use a lowercase branch name with letters, digits, dots or dashes.",
    noBranches: "This step has no branches.",
    branchExists: (name: string) => `Branch ${name} already exists.`,
    branchMissing: (name: string) => `Branch ${name} does not exist.`,
    parallelBranches: "Parallel needs at least two branches.",
    switchCase: "A switch needs at least one case.",
  },
  yaml: {
    notMapping: "A workflow is a mapping with an id and steps.",
    invalid: "invalid YAML",
    line: (line: number, message: string) => `Line ${line}: ${message}`,
    stepNeedsType: "Needs a type",
    unknownStepType: (type: string) => `Unknown step type "${type}"`,
    needsRepository: (type: string, repository: string) =>
      `"${type}" needs a repository, but the workflow's repository is ${repository}`,
  },
} as const;
