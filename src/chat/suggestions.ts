/**
 * The suggested prompts shown beside the chat composer, keyed off the page
 * the operator is on, chosen by the route's name.
 *
 * Prompts are questions an operator would actually ask on that page, not
 * demonstrations of the feature.
 */

/** The route as the page tag reads it; only these fields are consulted. */
export interface SuggestionRoute {
  name?: unknown;
  path?: string;
  params?: Record<string, unknown>;
  meta?: Record<string, unknown>;
}

/** The pages that get their own prompt set. */
export type SuggestionPage =
  | "run"
  | "runs"
  | "events"
  | "workflows"
  | "schedules"
  | "settings"
  | "default";

/** Which prompt set a route gets, by route name. */
export function suggestionPage(route: SuggestionRoute): SuggestionPage {
  const name = typeof route.name === "string" ? route.name : "";
  switch (name) {
    case "run":
      return "run";
    case "runs":
      return "runs";
    case "events":
      return "events";
    case "workflows":
      return "workflows";
    case "schedules":
    case "org-schedules":
    case "org-schedule-runs":
      return "schedules";
    default:
      break;
  }
  const path = route.path ?? "";
  if (route.meta?.settings === true || name.startsWith("settings-") || path.startsWith("/settings")) {
    return "settings";
  }
  return "default";
}

/** The prompts for a route. */
export function suggestionsForRoute(route: SuggestionRoute): string[] {
  switch (suggestionPage(route)) {
    case "run":
      return [
        "What is this run doing right now?",
        "Summarise what this run did",
        "Why is this run waiting?",
      ];
    case "runs":
      return [
        "Which runs are waiting on an approval?",
        "What failed in the last hour?",
        "Which runs are still going?",
      ];
    case "events":
      return [
        "Which events fired today?",
        "Why didn't my last event start a workflow?",
        "Show recent event deliveries",
      ];
    case "workflows":
      return [
        "Which workflow ran most recently?",
        "What did the last run change?",
        "Which workflows failed recently?",
      ];
    case "schedules":
      return [
        "When is the next scheduled run?",
        "Did the last scheduled run succeed?",
        "Which schedules are enabled?",
      ];
    case "settings":
      return [
        "Which model is Archie using right now?",
        "Which connectors are set up?",
        "Show recent access decisions",
      ];
    default:
      return [
        "Summarise today's runs",
        "What is waiting on me?",
        "Check system status",
      ];
  }
}
