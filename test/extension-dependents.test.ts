import assert from "node:assert/strict";
import test from "node:test";

import type { Credential, Extension } from "../src/lib/api.ts";
import { dependentsOf } from "../src/pages/settings/extensions/lib/dependents.ts";

function installation(over: Partial<Extension>): Extension {
  return {
    id: "inst-1",
    name: "age",
    package: "age",
    scope: "instance",
    contract: "archie.connector.v1",
    digest: "sha256:abc123",
    group: "integration",
    managed: true,
    version_pinned: false,
    dial: [],
    editable: true,
    overridden: false,
    enabled: true,
    state: "running",
    egress: [],
    settings: {},
    settings_schema: [],
    credentials: {},
    ...over,
  };
}

function credential(name: string, fields: Record<string, string>): Credential {
  return { id: name, name, kind: "token", scope: "instance", fields };
}

// Guards issue #52: uninstalling a package must not silently break what still
// references it. The instance's own installations go with the package; other
// scopes' installations and engine:key references do not.
test("what still references a package is listed as a dependent", () => {
  const cases: { name: string; installations: Extension[]; credentials: Credential[]; want: string[] }[] = [
    {
      name: "its own instance installation goes with the package",
      installations: [installation({ package: "age", scope: "instance" })],
      credentials: [],
      want: [],
    },
    {
      name: "an organisation installation of the package would be left behind",
      installations: [installation({ name: "team-age", package: "age", scope: "org" })],
      credentials: [],
      want: ["installation: team-age (org installation)"],
    },
    {
      name: "a credential resolving engine:key through it breaks",
      installations: [],
      credentials: [credential("telegram", { token: "age:bot-token" })],
      want: ["credential: telegram"],
    },
    {
      name: "a stored credential does not reference an engine",
      installations: [],
      credentials: [credential("telegram", { token: "stored" })],
      want: [],
    },
    {
      name: "a reference to another engine is not a dependent",
      installations: [],
      credentials: [credential("telegram", { token: "vault:bot-token" })],
      want: [],
    },
    {
      name: "another installation's _ref setting resolves through it",
      installations: [installation({ name: "calendar", package: "calendar", settings: { token_ref: "age:cal" } })],
      credentials: [],
      want: ["installation: calendar (secret reference)"],
    },
    {
      name: "a plain setting that merely starts with the name is not a reference",
      installations: [installation({ name: "calendar", package: "calendar", settings: { note: "age:cal" } })],
      credentials: [],
      want: [],
    },
  ];
  for (const c of cases) {
    assert.deepEqual(
      dependentsOf("age", c.installations, c.credentials).map((d) => `${d.kind}: ${d.label}`),
      c.want,
      c.name,
    );
  }
});
