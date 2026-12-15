import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createSSRApp, defineComponent, h } from "vue";
import { renderToString } from "vue/server-renderer";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

process.env.ARCHIE_ROUTE_DTS = "off";

const server = await createServer({
  configFile: fileURLToPath(new URL("../vite.config.ts", import.meta.url)),
  server: { middlewareMode: true },
  appType: "custom",
  logLevel: "error",
});

after(async () => server.close());

async function renderSetting(spec: unknown, value: string): Promise<string> {
  const { default: ExtensionSettingField } = await server.ssrLoadModule("/src/settings/ExtensionSettingField.vue");
  const Host = defineComponent({
    setup() {
      return () => h(ExtensionSettingField, { spec, id: "host-setting", modelValue: value });
    },
  });
  return renderToString(createSSRApp(Host));
}

test("host settings render object rows and their nested string-list rows", async () => {
  const html = await renderSetting(
    {
      key: "targets",
      label: "Targets",
      type: "list",
      items: {
        key: "target",
        type: "object",
        fields: [
          { key: "name", label: "Name", type: "string" },
          { key: "ports", label: "Ports", type: "list", items: { type: "string" } },
        ],
      },
    },
    '[{"name":"primary","ports":["443","8443"]}]',
  );

  assert.match(html, /Name/);
  assert.match(html, /primary/);
  assert.match(html, /Ports/);
  assert.match(html, /443/);
  assert.match(html, /8443/);
  assert.match(html, /Add row/);
  assert.match(html, /Remove row/);
  // A nested string list is tags inside its row, not a row editor of its own.
  assert.equal((html.match(/>Remove row</g) ?? []).length, 1);
});

test("host list item descriptors need no key or label", async () => {
  const html = await renderSetting(
    {
      key: "targets",
      label: "Targets",
      type: "list",
      items: {
        type: "object",
        fields: [{ key: "address", label: "Address", type: "string" }],
      },
    },
    '[{"address":"worker-1"}]',
  );

  assert.match(html, /Targets 1/);
  assert.match(html, /Address/);
  assert.match(html, /worker-1/);
  assert.doesNotMatch(html, /undefined/);
});

test("invalid composite values stay visible with an error instead of rendering as empty", async () => {
  const cases = [
    { value: '{"targets":[', error: /Stored value is not valid JSON/ },
    { value: '[]', error: /Stored value is invalid: Targets must be a JSON object/ },
  ];
  for (const item of cases) {
    const html = await renderSetting(
      { key: "targets", label: "Targets", type: "object", fields: [] },
      item.value,
    );
    assert.match(html, item.error);
    assert.match(html, /Repair value/);
  }
});

test("missing required descendants stay editable and report a required-field issue", async () => {
  const html = await renderSetting(
    {
      key: "targets",
      label: "Targets",
      type: "list",
      items: {
        type: "object",
        fields: [{ key: "name", label: "Name", type: "string", required: true }],
      },
    },
    "[{}]",
  );

  assert.match(html, /Name/);
  assert.match(html, /required/i);
  assert.doesNotMatch(html, /Repair value/);
});

test("composite values with the wrong container shape are rejected", async () => {
  const { readSettingValue } = await server.ssrLoadModule("/src/settings/setting-values.ts");
  const cases = [
    { spec: { type: "object" }, value: '["not an object"]' },
    { spec: { type: "list", items: { type: "string" } }, value: '{"not":"an array"}' },
    { spec: { type: "object", fields: [{ key: "ports", type: "list", items: { type: "string" } }] }, value: '{"ports":"not an array"}' },
    { spec: { type: "object", fields: [{ key: "retries", type: "number" }] }, value: '{"retries":""}' },
    { spec: { type: "object", fields: [{ key: "retries", type: "number" }] }, value: '{"retries":"7"}' },
  ];

  for (const item of cases) assert.equal(readSettingValue(item.spec, item.value).valid, false);
  assert.equal(readSettingValue({ type: "object" }, "").valid, false);
  assert.deepEqual(readSettingValue({ type: "object" }, "", false), { valid: true, value: {} });
});

test("host settings render declared object fields without a key-value textarea", async () => {
  const html = await renderSetting(
    {
      key: "endpoint",
      label: "Endpoint",
      type: "object",
      fields: [
        { key: "url", label: "URL", type: "string" },
        { key: "headers", label: "Headers", type: "list", items: { type: "string" } },
      ],
    },
    '{"url":"https://service.example","headers":["x-api-key"]}',
  );

  assert.match(html, /URL/);
  assert.match(html, /https:\/\/service\.example/);
  assert.match(html, /Headers/);
  assert.match(html, /x-api-key/);
  assert.doesNotMatch(html, /key=value/);
});

test("structured host settings serialize as compact JSON strings", async () => {
  const { serializeSettingValue } = await server.ssrLoadModule("/src/settings/setting-values.ts");

  assert.equal(serializeSettingValue({ type: "object" }, { url: "https://service.example", headers: ["x-api-key"] }), '{"url":"https://service.example","headers":["x-api-key"]}');
  assert.equal(serializeSettingValue({ type: "list", items: { type: "string" } }, ["443", "8443"]), '["443","8443"]');
});

test("stored composites separate structural validation from required completeness", async () => {
  const { readSettingValue, requiredSettingIssue } = await server.ssrLoadModule("/src/settings/setting-values.ts");
  const spec = {
    key: "host",
    label: "Host",
    type: "object",
    fields: [
      { key: "address", label: "Address", type: "string", required: true },
      { key: "mode", label: "Mode", type: "select", options: ["ssh", "local"] },
      { key: "retries", label: "Retries", type: "number" },
    ],
  };
  const cases = [
    { name: "unknown property", value: '{"address":"host","legacy":"value"}' },
    { name: "invalid choice", value: '{"address":"host","mode":"ftp"}' },
    { name: "invalid number", value: '{"address":"host","retries":"3"}' },
  ];

  for (const item of cases) {
    assert.equal(readSettingValue(spec, item.value, true).valid, false, item.name);
  }
  const incomplete = readSettingValue(spec, '{"mode":"ssh"}', true);
  assert.equal(incomplete.valid, true);
  if (incomplete.valid) assert.match(requiredSettingIssue(spec, incomplete.value) ?? "", /Address is required/);
  assert.match(requiredSettingIssue(spec, { address: "", mode: "ssh" }) ?? "", /Address is required/);
  assert.equal(requiredSettingIssue(spec, { address: "host", mode: "ssh" }), undefined);
  assert.equal(readSettingValue(spec, '{"address":"host","mode":"ssh","retries":3}', true).valid, true);
});

test("blank required nested numeric drafts remain structurally valid but incomplete", async () => {
  const { readSettingValue, requiredSettingIssue } = await server.ssrLoadModule("/src/settings/setting-values.ts");
  const spec = {
    key: "targets",
    label: "Targets",
    type: "list",
    items: {
      type: "object",
      fields: [
        { key: "name", label: "Name", type: "string", required: true },
        { key: "retries", label: "Retries", type: "number", required: true },
      ],
    },
  };

  const blank = readSettingValue(spec, '[{"name":"worker","retries":""}]');
  assert.equal(blank.valid, true, "a blank required number is an incomplete draft, not malformed JSON");
  if (blank.valid) assert.match(requiredSettingIssue(spec, blank.value) ?? "", /Retries is required/);
  assert.equal(readSettingValue(spec, '[{"name":"worker","retries":"many"}]').valid, false);
  assert.equal(readSettingValue(spec, '[{"name":"worker","retries":7}]').valid, true);
});

test("blank typed-list scalar drafts are structurally valid but incomplete", async () => {
  const { readSettingValue, requiredSettingIssue } = await server.ssrLoadModule("/src/settings/setting-values.ts");
  const cases = [
    { name: "number", item: { type: "number", label: "Retries" }, blank: "", complete: 4, malformed: "many" },
    { name: "select", item: { type: "select", label: "Mode", options: ["fast", "safe"] }, blank: "", complete: "safe", malformed: "unknown" },
    { name: "string", item: { type: "string", label: "Name" }, blank: "", complete: "worker" },
    { name: "text", item: { type: "text", label: "Notes" }, blank: "", complete: "details", malformed: 7 },
    { name: "duration", item: { type: "duration", label: "Timeout" }, blank: "", complete: "1h", malformed: 7 },
    { name: "empty item type", item: { type: "", label: "Value" }, blank: "", complete: "filled" },
    { name: "omitted item type", item: { label: "Value" }, blank: "", complete: "filled" },
  ];

  for (const item of cases) {
    const spec = { key: "values", label: "Values", type: "list", items: item.item };
    const draft = readSettingValue(spec, JSON.stringify([item.blank]));
    assert.equal(draft.valid, true, `${item.name} blank row remains structurally valid`);
    if (draft.valid) assert.match(requiredSettingIssue(spec, draft.value) ?? "", /row 1/i, `${item.name} blank row is incomplete`);
    assert.equal(readSettingValue(spec, JSON.stringify([item.complete])).valid, true, `${item.name} valid value is accepted`);
    if (item.malformed !== undefined) assert.equal(readSettingValue(spec, JSON.stringify([item.malformed])).valid, false, `${item.name} malformed value remains invalid`);
  }

  const booleanSpec = { key: "flags", label: "Flags", type: "list", items: { type: "boolean" } };
  const falseFlag = readSettingValue(booleanSpec, "[false]");
  assert.equal(falseFlag.valid, true, "false remains a valid boolean row");
  if (falseFlag.valid) assert.equal(requiredSettingIssue(booleanSpec, falseFlag.value), undefined, "false does not block submission");

  const optionalNumber = { type: "object", fields: [{ key: "retries", type: "number" }] };
  assert.equal(readSettingValue(optionalNumber, "{}").valid, true, "omitted optional number stays valid");
  assert.equal(readSettingValue(optionalNumber, '{"retries":""}').valid, false, "blank optional object number is not a list draft");
});

test("required typed lists reject empty arrays at the root and in nested fields", async () => {
  const { requiredSettingIssue } = await server.ssrLoadModule("/src/settings/setting-values.ts");
  const requiredList = { key: "targets", label: "Targets", type: "list", required: true, items: { type: "string" } };
  const nestedList = {
    key: "settings",
    label: "Settings",
    type: "object",
    fields: [{ key: "targets", label: "Targets", type: "list", required: true, items: { type: "string" } }],
  };

  assert.match(requiredSettingIssue(requiredList, []) ?? "", /Targets is required/);
  assert.match(requiredSettingIssue(nestedList, { targets: [] }) ?? "", /Targets is required/);
  assert.equal(requiredSettingIssue({ ...requiredList, required: false }, []), undefined);
  assert.equal(requiredSettingIssue({ key: "legacy", type: "list", required: true }, []), undefined);
});

test("new installation settings follow the selected accepted package version", async () => {
  const { acceptedInstallationSettings } = await server.ssrLoadModule("/src/pages/settings/extensions/lib/installation-settings.ts");
  const pkg = {
    name: "calendar",
    default_version: "1.1.0",
    versions: [
      { version: "1.0.0", accepted: {}, settings: [{ key: "legacy", type: "string" }] },
      { version: "1.1.0", accepted: {}, settings: [{ key: "default", type: "string" }] },
      { version: "1.2.0", accepted: {}, settings: [{ key: "new", type: "object", fields: [] }] },
      { version: "1.3.0", accepted: null, settings: [{ key: "unaccepted", type: "string" }] },
    ],
  };

  assert.deepEqual(acceptedInstallationSettings(pkg, "1.2.0"), {
    version: "1.2.0",
    schema: [{ key: "new", type: "object", fields: [] }],
  });
  assert.deepEqual(acceptedInstallationSettings(pkg, ""), {
    version: undefined,
    schema: [{ key: "default", type: "string" }],
  });
  assert.deepEqual(acceptedInstallationSettings({ ...pkg, default_version: "1.3.0" }, ""), {
    version: "1.0.0",
    schema: [{ key: "legacy", type: "string" }],
  });
});
