import assert from "node:assert/strict";
import test from "node:test";

import {
  ALERT_SEVERITIES,
  ALERT_STATES,
  alertSeverityLabel,
  alertSeverityTone,
  alertStateLabel,
  alertStateTone,
  canAcknowledge,
  canReopen,
  canSuppress,
  suppressUntilInput,
  suppressUntilIso,
} from "../src/alerts/alerts.ts";

test("the alert vocabulary comes from the server's states and severities", () => {
  assert.deepEqual(ALERT_STATES, ["open", "acknowledged", "suppressed", "resolved"]);
  assert.deepEqual(ALERT_SEVERITIES, ["critical", "high", "medium", "low", "info"]);
  assert.equal(alertStateLabel("acknowledged"), "Acknowledged");
  assert.equal(alertSeverityLabel("critical"), "Critical");
});

test("each state and severity has a tone", () => {
  assert.equal(alertStateTone("open"), "warn");
  assert.equal(alertStateTone("resolved"), "ok");
  assert.equal(alertSeverityTone("critical"), "danger");
  assert.equal(alertSeverityTone("low"), "idle");
});

test("the transitions offered are the ones the server accepts from each state", () => {
  const allowed: Record<string, [boolean, boolean, boolean]> = {
    open: [true, false, true],
    acknowledged: [false, true, true],
    suppressed: [false, true, false],
    resolved: [false, false, false],
  };
  for (const [state, [ack, reopen, suppress]] of Object.entries(allowed)) {
    const s = state as (typeof ALERT_STATES)[number];
    assert.equal(canAcknowledge(s), ack, `acknowledge from ${state}`);
    assert.equal(canReopen(s), reopen, `reopen from ${state}`);
    assert.equal(canSuppress(s), suppress, `suppress from ${state}`);
  }
});

test("the suppress input round-trips to a future instant", () => {
  const local = suppressUntilInput(new Date(2026, 11, 20, 9, 30));
  assert.equal(local, "2026-12-20T09:30");
  assert.equal(suppressUntilIso(local), new Date(2026, 11, 20, 9, 30).toISOString());
  assert.ok(Date.parse(suppressUntilIso(suppressUntilInput())) > Date.now(), "default is in the future");
});
