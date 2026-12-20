import assert from "node:assert/strict";
import test from "node:test";

import {
  attemptsCount,
  autonomyCount,
  blackoutInput,
  blackoutIso,
  recurrenceCount,
  sandboxAgentsCount,
  toDraft,
  toPayload,
} from "../src/pages/org/approvals/lib/settings.ts";

// The organisation settings as the server returns them. The page edits some
// fields and sends the rest back as it read them.
const saved = {
  approval_deadline: "24h",
  default_owner: "someone",
  escalation: [{ account: "someone", deadline: "4h" }],
  propose_autonomy_after: 3,
  frozen: false,
};

// Guards #2124: how many approvals earn an autonomy proposal is part of the
// organisation settings but had no control on the approvals page, so an
// operator could read it only through the API and could not change it.
test("the approvals draft carries the count that earns a proposal", () => {
  assert.equal(toDraft(saved).propose_autonomy_after, 3);
  assert.equal(toDraft({ ...saved, propose_autonomy_after: 12 }).propose_autonomy_after, 12);
});

test("saving sends the edited count with the fields the page does not edit", () => {
  const draft = { ...toDraft(saved), propose_autonomy_after: 7 };
  const body = toPayload(saved, draft);
  assert.equal(body.propose_autonomy_after, 7);
  assert.equal(body.frozen, false, "a field the page does not edit is sent back as it was read");
  assert.equal(body.approval_deadline, "24h");
});

// The server accepts one to a hundred approvals; past that no action type could
// ever earn a proposal, so the field never sends a value outside the range.
test("a count outside the server's range becomes the nearest bound", () => {
  for (const [typed, want] of [
    [0, 1],
    [-4, 1],
    [1, 1],
    [100, 100],
    [101, 100],
  ] as const) {
    assert.equal(autonomyCount(typed), want, String(typed));
  }
});

test("the draft carries the recurrence threshold, attempts and timing the page now edits", () => {
  const settings = {
    ...saved,
    recurrence_threshold: 6,
    attempts_per_run: 30,
    timing: {
      zone: "Australia/Sydney",
      start: "09:00",
      end: "17:00",
      days: ["mon", "tue"],
      blackouts: [{ from: "2026-12-20T00:00:00Z", to: "2026-12-21T00:00:00Z", reason: "release" }],
    },
  } as never;
  const draft = toDraft(settings);
  assert.equal(draft.recurrence_threshold, 6);
  assert.equal(draft.attempts_per_run, 30);
  assert.deepEqual(draft.timing.days, ["mon", "tue"]);
  assert.equal(draft.timing.blackouts[0]?.reason, "release");
  const body = toPayload(settings as never, { ...draft, frozen: true, timing: { ...draft.timing, start: "08:00" } });
  assert.equal(body.frozen, true);
  assert.equal((body.timing as { start: string }).start, "08:00");
});

test("the new bounds clamp to what the server accepts", () => {
  for (const [typed, want] of [[0, 2], [1, 2], [2, 2], [100, 100], [101, 100], [NaN, 2]] as const) {
    assert.equal(recurrenceCount(typed), want, `recurrence ${String(typed)}`);
  }
  for (const [typed, want] of [[1, 2], [2, 2], [200, 200], [500, 200]] as const) {
    assert.equal(attemptsCount(typed), want, `attempts ${String(typed)}`);
  }
  for (const [typed, want] of [[0, 1], [1, 1], [4, 4], [64, 64], [65, 64], [NaN, 1]] as const) {
    assert.equal(sandboxAgentsCount(typed), want, `sandbox agents ${String(typed)}`);
  }
});

// Guards #132: sandbox_agents_per_run is part of the organisation settings but
// had no control on the approvals page, so the PUT was rejected when the field
// was absent from the save.
test("the draft carries sandbox agents per run and the save sends it", () => {
  const settings = { ...saved, sandbox_agents_per_run: 8 } as never;
  const draft = toDraft(settings);
  assert.equal(draft.sandbox_agents_per_run, 8);
  const body = toPayload(settings, { ...draft, sandbox_agents_per_run: 12 });
  assert.equal(body.sandbox_agents_per_run, 12);
});

test("blackout times round-trip between the wire instant and the datetime input", () => {
  const iso = "2026-12-20T03:30:00.000Z";
  const local = blackoutInput(iso);
  assert.match(local, /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
  assert.equal(blackoutIso(local), iso);
  assert.equal(blackoutInput(""), "");
});
