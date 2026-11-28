import assert from "node:assert/strict";
import test from "node:test";

test("extension preview chooses an offered version when catalogue defaults are stale", async () => {
  const { previewVersion } = await import("../src/pages/settings/extensions/lib/catalogue-preview.ts");
  const cases = [
    {
      name: "keeps an offered default ahead of latest",
      entry: { default_version: "1.1.0", latest: "1.2.0", versions: [{ version: "1.1.0" }, { version: "1.2.0" }] },
      expected: "1.1.0",
    },
    {
      name: "falls back to latest when default is no longer offered",
      entry: { default_version: "1.0.0", latest: "1.2.0", versions: [{ version: "1.2.0" }] },
      expected: "1.2.0",
    },
    {
      name: "falls back to the first offered version when both hints are stale",
      entry: { default_version: "1.0.0", latest: "1.2.0", versions: [{ version: "1.1.0" }] },
      expected: "1.1.0",
    },
    {
      name: "returns empty when no versions are offered",
      entry: { default_version: "1.0.0", latest: "1.2.0", versions: [] },
      expected: "",
    },
  ];

  for (const { name, entry, expected } of cases) {
    assert.equal(previewVersion(entry), expected, name);
  }
});
