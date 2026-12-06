// A structured setting travels as a JSON string in the same string map as every
// other setting. A value that is written back as a JSON string instead of an
// object is rejected by the server, and a field the operator never filled in
// must not reach it as an empty string, so both directions are pinned here.
import assert from "node:assert/strict";
import test from "node:test";

import { decodeList, decodeObject, encodeList, encodeObject, textFromValue, valueFromText, wireKind } from "../src/settings/structured-value.ts";

test("textFromValue shows stored values as text", () => {
  const cases: Array<[unknown, string]> = [
    ["smtp.example.com:25", "smtp.example.com:25"],
    [{ host: "a", port: 22 }, '{"host":"a","port":22}'],
    [[{ host: "a" }], '[{"host":"a"}]'],
    [undefined, ""],
    [null, ""],
  ];
  for (const [value, text] of cases) assert.equal(textFromValue(value), text);
});

test("valueFromText stores a nested field as the type the server validates", () => {
  const cases: Array<[string, string, unknown]> = [
    ["", "string", undefined],
    ["   ", "number", undefined],
    ["dc-1.example.com", "string", "dc-1.example.com"],
    ["3", "number", 3],
    ["not-a-number", "number", "not-a-number"],
    ["true", "boolean", true],
    ["false", "boolean", false],
    ['{"address":"10.0.0.1"}', "json", { address: "10.0.0.1" }],
    ["[{\"address\":\"10.0.0.1\"}]", "json", [{ address: "10.0.0.1" }]],
    ["{broken", "json", "{broken"],
  ];
  for (const [text, kind, value] of cases) assert.deepEqual(valueFromText(text, kind), value, `${kind}: ${text}`);
});

test("wireKind keeps an object or an itemised list as JSON", () => {
  assert.equal(wireKind(undefined, false), "string");
  assert.equal(wireKind("object", false), "json");
  assert.equal(wireKind("list", false), "list");
  assert.equal(wireKind("list", true), "json");
  assert.equal(wireKind("number", false), "number");
});

test("decodeObject reads an object setting and ignores other text", () => {
  assert.deepEqual(decodeObject(""), {});
  assert.deepEqual(decodeObject('{"hosts":[{"address":"10.0.0.1"}]}'), { hosts: [{ address: "10.0.0.1" }] });
  assert.deepEqual(decodeObject("[1,2]"), {});
  assert.deepEqual(decodeObject("plain text"), {});
});

test("encodeObject drops a field that holds nothing, so a blank control sends no key", () => {
  assert.equal(encodeObject({ host: "a", user: "", tags: [], notes: { one: "" } }), '{"host":"a"}');
  assert.equal(encodeObject({ host: "", user: "" }), "");
  assert.equal(encodeObject({}), "");
  assert.equal(encodeObject({ hosts: [{ address: "10.0.0.1", port: 22 }] }), '{"hosts":[{"address":"10.0.0.1","port":22}]}');
  assert.equal(encodeObject({ enabled: false }), '{"enabled":false}');
});

test("decodeList reads rows and ignores other text", () => {
  assert.deepEqual(decodeList(""), []);
  assert.deepEqual(decodeList('[{"address":"10.0.0.1"}]'), [{ address: "10.0.0.1" }]);
  assert.deepEqual(decodeList('["a","b"]'), ["a", "b"]);
  assert.deepEqual(decodeList('{"a":1}'), []);
});

test("encodeList keeps a row the operator added, and sends nothing for an emptied list", () => {
  assert.equal(encodeList([]), "");
  assert.equal(encodeList([{}]), "[{}]");
  assert.equal(encodeList([{ address: "10.0.0.1" }]), '[{"address":"10.0.0.1"}]');
});

test("an object with a list of objects survives a decode and encode round trip", () => {
  const stored = '{"hosts":[{"address":"10.0.0.1","port":22}],"label":"fleet"}';
  assert.equal(encodeObject(decodeObject(stored)), stored);
  const rows = decodeList(encodeList(decodeList('[{"address":"10.0.0.1"}]')));
  assert.deepEqual(rows, [{ address: "10.0.0.1" }]);
});
