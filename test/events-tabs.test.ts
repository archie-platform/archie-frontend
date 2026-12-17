import assert from "node:assert/strict";
import test from "node:test";
import { activeTab, availableTabs } from "../src/pages/events/lib/tab-selection.ts";

test("Events hides only capabilities explicitly disabled by the server", () => {
  const cases: Array<[Record<string, boolean> | null | undefined, string[]]> = [
    [null, ["events", "sources", "triggers", "schedules", "inspector"]],
    [undefined, ["events", "sources", "triggers", "schedules", "inspector"]],
    [{ captures: true, events: false }, ["inspector"]],
    [{ events: false, captures: true }, ["inspector"]],
    [{ events: true, captures: false }, ["events", "sources", "triggers", "schedules"]],
    [{ events: false, captures: false }, []],
  ];
  for (const [sections, expected] of cases) {
    assert.deepEqual(availableTabs(sections).map((tab) => tab.id), expected, JSON.stringify(sections));
  }
});

test("Events bookmarks select an available tab or fall back to the first", () => {
  const cases: Array<[Record<string, boolean> | null, string, string]> = [
    [null, "inspector", "inspector"],
    [{ events: false, captures: false }, "inspector", ""],
    [{ events: false, captures: false }, "", ""],
    // A bookmark for a tab this build no longer offers falls back.
    [{ events: true, captures: false }, "curators", "events"],
    [{ events: false, captures: false }, "curators", ""],
    // The retired Mappings tab falls back like any other unknown tab.
    [null, "mappings", "events"],
  ];
  for (const [sections, requested, expected] of cases) {
    assert.equal(activeTab(requested, availableTabs(sections)), expected, `${JSON.stringify(sections)}: ${requested}`);
  }
});
