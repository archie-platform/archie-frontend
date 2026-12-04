// Run against local Vite only; every API request is intercepted.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { test } = require('node:test');
const { chromium } = require('playwright');

const base = new URL(process.argv[2] ?? 'http://127.0.0.1:5173');
assert.equal(base.hostname, '127.0.0.1', 'use a local Vite server');
const installationId = '11111111-1111-4111-8111-111111111111';
const grants = { egress: [], env: [], credentials: [] };
const schema = [{
  key: 'targets', label: 'Targets', type: 'list', required: true,
  items: {
    type: 'object',
    fields: [
      { key: 'name', label: 'Name', type: 'string', required: true },
      { key: 'retries', label: 'Retries', type: 'number' },
      { key: 'mode', label: 'Mode', type: 'select', options: ['fast', 'safe'] },
      { key: 'ports', label: 'Ports', type: 'list', items: { type: 'string' } },
    ],
  },
}];
const packageView = {
  id: 'package-calendar', name: 'calendar', contract: 'connector', group: 'integration',
  display_name: 'Calendar', default_version: '1.0.0', managed: false, update_policy: 'manual',
  versions: [{
    version: '1.0.0', digest: 'sha256:test', declared: grants, accepted: grants, settings: schema,
    default: true, installations: 1, created_at: '2026-01-01T00:00:00Z',
  }],
  accepted_at: '2026-01-01T00:00:00Z',
};
const installation = {
  id: installationId, name: 'calendar', package: 'calendar', scope: 'person', editable: true,
  overridden: false, state: 'stopped', egress: [], settings: { targets: '{"server":', legacy: 'preserve-me' },
  settings_schema: [{ key: 'targets', label: 'Targets', type: 'object', fields: [{ key: 'server', label: 'Server', type: 'string' }] }],
  credentials: {}, enabled: true, version: '1.0.0', contract: 'connector',
};
const catalogueEntry = {
  name: 'calendar', display_name: 'Calendar', description: 'An installable extension.',
  contract: 'connector', group: 'integration', latest: '1.0.0', installed: false, update_available: false,
  versions: [{
    version: '1.0.0', digest: 'sha256:test', grants, settings: schema, registered: true,
    changes: [], compatible: true, added_grants: grants, added_settings: [],
  }],
};
const layoutInstallation = {
  ...installation,
  settings: { targets: '[]' },
  settings_schema: schema,
};

async function openDashboard(t, options = {}) {
  const { viewport = { width: 1440, height: 900 }, route = '/settings/extensions', extension = installation, catalogue = catalogueEntry } = options;
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport });
  page.setDefaultTimeout(5000);
  const writes = [];
  const errors = [];
  page.on('pageerror', (error) => errors.push(`page: ${error.message}`));
  page.on('console', (message) => {
    if (message.type() === 'error' || message.type() === 'warning') errors.push(`${message.type()}: ${message.text()}`);
  });
  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() !== 'GET') {
      const body = request.postDataJSON();
      writes.push({ method: request.method(), path, body });
      return route.fulfill({ json: installation });
    }
    if (path === '/api/stream') return route.fulfill({ status: 200, contentType: 'text/event-stream', body: ': ready\n\n' });
    const data = {
      '/api/auth/status': { setup_required: false, user: { id: 'operator', display_name: 'Operator', kind: 'operator' }, instance: 'archie' },
      '/api/authentication': { public_url: base.origin, oidc_issuer: '', oidc_client_id: '', oidc_audience: '', trusted_proxies: [] },
      '/api/capabilities': { sections: { chat: false } },
      '/api/orgs': { orgs: [], current: '', instance_admin: true },
      '/api/alerts': { alerts: [] },
      '/api/approvals': [],
      '/api/runs': [],
      '/api/credentials': [],
      '/api/extensions': [extension],
      '/api/packages': [packageView],
      '/api/extensions/catalogue': [catalogue],
      '/api/extensions/catalogue-source': { configured: true },
    };
    return route.fulfill({ json: data[path] ?? {} });
  });
  await page.goto(new URL(route, base).href);
  return { page, writes, errors };
}

async function assertDialogLayout(dialog, page, viewport, screenshotPath) {
  const body = dialog.locator('[data-host-dialog-body]');
  const row = dialog.getByRole('group', { name: 'Targets 1', exact: true });
  assert.equal(await body.count(), 1, 'dialog has one dedicated scroll body');
  const header = dialog.locator('[data-slot="dialog-header"]');
  const footer = dialog.locator('[data-slot="dialog-footer"]');
  const dialogBox = await dialog.boundingBox();
  const bodyBox = await body.boundingBox();
  const headerBox = await header.boundingBox();
  const footerBox = await footer.boundingBox();
  assert.ok(dialogBox && bodyBox && headerBox && footerBox);
  assert.ok(dialogBox.x >= 0 && dialogBox.x + dialogBox.width <= viewport.width);
  assert.ok(headerBox.y + headerBox.height <= bodyBox.y);
  assert.ok(bodyBox.y + bodyBox.height <= footerBox.y);
  assert.ok(footerBox.y + footerBox.height <= viewport.height);
  assert.equal(await body.evaluate((el) => el.scrollWidth <= el.clientWidth), true, 'scroll body has no horizontal overflow');
  assert.equal(await dialog.evaluate((el) => el.scrollWidth <= el.clientWidth), true, 'dialog has no horizontal overflow');
  assert.equal(await body.evaluate((el) => el.scrollHeight > el.clientHeight), true, 'long form scrolls inside the body');

  const addRow = row.getByRole('button', { name: 'Add row to Ports' });
  for (const control of [
    row.getByLabel('Name', { exact: true }),
    row.getByLabel('Retries', { exact: true }),
    row.getByLabel('Mode', { exact: true }),
    addRow,
  ]) {
    const box = await control.boundingBox();
    assert.ok(box && box.x >= bodyBox.x && box.x + box.width <= bodyBox.x + bodyBox.width, 'nested control fits in body');
  }

  await body.evaluate((el) => { el.scrollTop = 0; });
  if (screenshotPath) await page.screenshot({ path: screenshotPath });
  await addRow.scrollIntoViewIfNeeded();
  const visibleAddBox = await addRow.boundingBox();
  const visibleBodyBox = await body.boundingBox();
  assert.ok(visibleAddBox && visibleBodyBox && visibleAddBox.y >= visibleBodyBox.y && visibleAddBox.y + visibleAddBox.height <= visibleBodyBox.y + visibleBodyBox.height);
  await addRow.focus();
  assert.equal(await addRow.evaluate((el) => document.activeElement === el), true, 'nested row action receives focus');
  if (screenshotPath) await page.screenshot({ path: screenshotPath.replace(/\.png$/, '-scroll.png') });
  await page.keyboard.press('Enter');
  await row.getByLabel('Ports 9', { exact: true }).waitFor({ state: 'visible' });
  assert.ok(await body.evaluate((el) => el.scrollTop > 0), 'body accepts scrolling');
  assert.equal(await dialog.evaluate((el) => el.scrollTop), 0, 'dialog surface itself does not scroll');
  assert.ok(await header.isVisible());
  assert.ok(await footer.isVisible());
}

test('content dialogs keep headers and footers visible and scroll their body at both widths', async (t) => {
  const views = [
    { name: 'wide', viewport: { width: 1440, height: 900 } },
    { name: 'narrow', viewport: { width: 390, height: 844 } },
  ];
  for (const view of views) {
    for (const kind of ['installation', 'catalogue', 'settings']) {
      const route = kind === 'catalogue' ? '/settings/extensions/marketplace' : '/settings/extensions';
      const extension = kind === 'settings' ? layoutInstallation : installation;
      const { page, errors } = await openDashboard(t, { viewport: view.viewport, route, extension });
      if (kind === 'installation') await page.getByRole('button', { name: 'New installation', exact: true }).click();
      else if (kind === 'catalogue') await page.getByRole('button', { name: 'Install calendar', exact: true }).click();
      else await page.getByRole('button', { name: 'Settings for calendar', exact: true }).click();

      const dialog = page.getByRole('dialog');
      await dialog.waitFor({ state: 'visible' });
      await dialog.getByRole('button', { name: 'Add row to Targets' }).click();
      const row = dialog.getByRole('group', { name: 'Targets 1', exact: true });
      for (let index = 0; index < 8; index++) await row.getByRole('button', { name: 'Add row to Ports' }).click();

      const screenshotPath = kind === 'installation' && process.env.HOST_SETTINGS_SCREENSHOT_DIR
        ? path.join(process.env.HOST_SETTINGS_SCREENSHOT_DIR, `archie-203-host-row-${view.name}.png`)
        : undefined;
      if (screenshotPath) fs.mkdirSync(path.dirname(screenshotPath), { recursive: true });
      await assertDialogLayout(dialog, page, view.viewport, screenshotPath);
      assert.deepEqual(errors, [], `${kind} dialog ${view.name} viewport has no console warnings or page errors`);
    }
  }
});

test('required host settings block installation until the required row fields are complete', async (t) => {
  const { page, writes, errors } = await openDashboard(t);
  await page.getByRole('button', { name: 'New installation', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'New installation' });
  const install = dialog.getByRole('button', { name: 'Install', exact: true });
  assert.equal(await install.isDisabled(), true, 'required root list is absent');

  await dialog.getByRole('button', { name: 'Add row to Targets' }).click();
  const row = dialog.getByRole('group', { name: 'Targets 1', exact: true });
  await row.getByLabel('Name', { exact: true }).waitFor({ state: 'visible' });
  assert.equal(await install.isDisabled(), true, 'required object field is empty');
  await row.getByLabel('Name', { exact: true }).fill('worker');
  assert.equal(await install.isDisabled(), false);
  await install.click();
  await dialog.waitFor({ state: 'hidden' });

  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].body.settings, { targets: '[{"name":"worker"}]' });
  assert.deepEqual(errors, []);
});

test('an incomplete required object row keeps its typed controls editable', async (t) => {
  const { page, errors } = await openDashboard(t);
  await page.getByRole('button', { name: 'New installation', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'New installation' });
  await dialog.getByRole('button', { name: 'Add row to Targets' }).click();
  const row = dialog.getByRole('group', { name: 'Targets 1', exact: true });
  await row.getByLabel('Name', { exact: true }).waitFor({ state: 'visible' });
  assert.equal(await dialog.getByRole('button', { name: 'Install', exact: true }).isDisabled(), true);
  assert.deepEqual(errors, []);
});

test('catalogue installation still requires settings when Run is switched off', async (t) => {
  const originalSettings = catalogueEntry.versions[0].settings;
  catalogueEntry.versions[0].settings = [{ key: 'endpoint', label: 'Endpoint', type: 'string', required: true }];
  try {
    const { page, writes, errors } = await openDashboard(t, { route: '/settings/extensions/marketplace' });
    await page.getByRole('button', { name: 'Install calendar', exact: true }).click();
    const dialog = page.getByRole('dialog', { name: 'Install Calendar' });
    const install = dialog.getByRole('button', { name: 'Install', exact: true });
    assert.equal(await install.isDisabled(), true, 'required root setting is absent');
    await dialog.getByRole('switch', { name: 'Run' }).click();
    assert.equal(await install.isDisabled(), true, 'Run does not make required settings optional');
    assert.equal(writes.length, 0);
    assert.deepEqual(errors, []);
  } finally {
    catalogueEntry.versions[0].settings = originalSettings;
  }
});

test('settings edit blocks save until a required choice is selected', async (t) => {
  const requiredChoice = {
    ...installation,
    settings: {},
    settings_schema: [{ key: 'mode', label: 'Mode', type: 'select', options: ['fast', 'safe'], required: true }],
  };
  const { page, writes, errors } = await openDashboard(t, { extension: requiredChoice });
  await page.getByRole('button', { name: 'Settings for calendar', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings for calendar' });
  const save = dialog.getByRole('button', { name: 'Save and restart', exact: true });
  assert.equal(await save.isDisabled(), true);

  await dialog.getByLabel('Mode', { exact: true }).click();
  await page.getByRole('option', { name: 'safe', exact: true }).click();
  assert.equal(await save.isDisabled(), false);
  await save.click();

  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].body.settings, { mode: 'safe' });
  assert.deepEqual(errors, []);
});
test('host row editing adds, removes and edits rows into compact JSON settings', async (t) => {
  const { page, writes, errors } = await openDashboard(t);
  await page.getByRole('button', { name: 'New installation', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'New installation' });
  await dialog.getByRole('button', { name: 'Add row to Targets' }).click();
  const firstTarget = dialog.getByRole('group', { name: 'Targets 1', exact: true });
  await firstTarget.getByLabel('Name', { exact: true }).fill('worker');
  await dialog.getByRole('button', { name: 'Add row to Targets' }).click();
  await dialog.getByRole('group', { name: 'Targets 2', exact: true }).getByLabel('Name', { exact: true }).fill('discarded');
  await dialog.getByRole('button', { name: 'Remove row 2 from Targets', exact: true }).click();
  await firstTarget.getByRole('button', { name: 'Add row to Ports' }).click();
  await firstTarget.getByLabel('Ports 1', { exact: true }).fill('443');
  await firstTarget.getByRole('button', { name: 'Add row to Ports' }).click();
  await firstTarget.getByLabel('Ports 2', { exact: true }).fill('8443');
  await firstTarget.getByRole('button', { name: 'Remove row 2 from Ports', exact: true }).click();
  await dialog.getByRole('button', { name: 'Install', exact: true }).click();
  await dialog.waitFor({ state: 'hidden' });

  assert.equal(writes.length, 1);
  assert.equal(writes[0].method, 'POST');
  assert.equal(writes[0].path, '/api/installations');
  assert.deepEqual(writes[0].body.settings, { targets: '[{"name":"worker","ports":["443"]}]' });

  await page.getByRole('button', { name: 'New installation', exact: true }).click();
  const editedDialog = page.getByRole('dialog', { name: 'New installation' });
  await editedDialog.getByRole('button', { name: 'Add row to Targets' }).click();
  const editedTarget = editedDialog.getByRole('group', { name: 'Targets 1', exact: true });
  await editedTarget.getByLabel('Name', { exact: true }).fill('configured');
  await editedTarget.getByLabel('Retries', { exact: true }).fill('7');
  await editedTarget.getByLabel('Mode', { exact: true }).click();
  await page.getByRole('option', { name: 'safe', exact: true }).click();
  await editedDialog.getByRole('button', { name: 'Install', exact: true }).click();
  await editedDialog.waitFor({ state: 'hidden' });

  assert.equal(writes.length, 2);
  assert.deepEqual(writes[1].body.settings, { targets: '[{"name":"configured","retries":7,"mode":"safe"}]' });
  assert.deepEqual(errors, [], 'host row editing has no console warnings or page errors');
});

test('an invalid stored composite blocks save until repaired and preserves other settings', async (t) => {
  const { page, writes, errors } = await openDashboard(t);
  await page.getByRole('button', { name: 'Edit calendar', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Edit calendar' });
  await dialog.getByRole('alert').filter({ hasText: 'Stored value is not valid JSON' }).waitFor();
  assert.equal(await dialog.getByRole('button', { name: 'Save and restart' }).isDisabled(), true);
  assert.equal(await dialog.locator('#installation-settings').inputValue(), 'legacy=preserve-me');

  await dialog.getByRole('button', { name: 'Repair value', exact: true }).click();
  const repair = dialog.getByLabel('Repair raw JSON', { exact: true });
  assert.equal(await repair.inputValue(), '{"server":');
  await repair.fill('{"server":"repaired"}');
  await dialog.getByRole('button', { name: 'Apply repaired value', exact: true }).click();
  assert.equal(await dialog.getByRole('button', { name: 'Save and restart' }).isDisabled(), false);
  await dialog.getByRole('button', { name: 'Save and restart', exact: true }).click();

  assert.equal(writes.length, 1);
  assert.equal(writes[0].method, 'PUT');
  assert.equal(writes[0].path, `/api/installations/${installationId}`);
  assert.deepEqual(writes[0].body.settings, { legacy: 'preserve-me', targets: '{"server":"repaired"}' });
  assert.deepEqual(errors, [], 'repair has no console warnings or page errors');
});

test('clearing a required nested number keeps the typed editor and blocks save until repaired', async (t) => {
  const requiredNumericExtension = {
    ...installation,
    settings: { endpoint: '{"name":"worker","retries":5,"delay":8}' },
    settings_schema: [{
      key: 'endpoint', label: 'Endpoint', type: 'object',
      fields: [
        { key: 'name', label: 'Name', type: 'string', required: true },
        { key: 'retries', label: 'Retries', type: 'number', required: true },
        { key: 'delay', label: 'Delay', type: 'number' },
      ],
    }],
  };
  const { page, writes, errors } = await openDashboard(t, { extension: requiredNumericExtension });
  await page.getByRole('button', { name: 'Settings for calendar', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings for calendar' });
  const save = dialog.getByRole('button', { name: 'Save and restart', exact: true });
  const retries = dialog.getByLabel('Retries', { exact: true });
  const delay = dialog.getByLabel('Delay', { exact: true });

  assert.equal(await retries.inputValue(), '5');
  await delay.fill('');
  await delay.press('Tab');
  assert.equal(await dialog.getByRole('button', { name: 'Repair value' }).count(), 0, 'blank optional numbers are omitted instead of treated as malformed');
  assert.equal(await save.isDisabled(), false, 'blank optional number does not block save');

  await retries.fill('');
  await retries.press('Tab');
  await dialog.getByRole('alert').filter({ hasText: 'Retries is required' }).waitFor();
  assert.equal(await dialog.getByRole('button', { name: 'Repair value' }).count(), 0);
  assert.equal(await retries.isVisible(), true, 'the required number remains editable');
  assert.equal(await save.isDisabled(), true, 'blank required number blocks save');
  assert.equal(writes.length, 0);

  await retries.fill('6');
  await retries.press('Tab');
  await dialog.getByRole('alert').filter({ hasText: 'Retries is required' }).waitFor({ state: 'hidden' });
  assert.equal(await save.isDisabled(), false, 're-entering a number enables save');
  await save.click();
  await dialog.waitFor({ state: 'hidden' });

  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].body.settings, { endpoint: '{"name":"worker","retries":6}' });
  assert.deepEqual(errors, []);
});

async function addCompleteAndRemoveLastRow(dialog, submit, flow) {
  await dialog.getByRole('button', { name: 'Add row to Targets', exact: true }).click();
  const row = dialog.getByRole('group', { name: 'Targets 1', exact: true });
  await row.getByLabel('Name', { exact: true }).fill('worker');
  assert.equal(await submit.isDisabled(), false, `${flow}: a completed required row allows submission`);
  await row.getByRole('button', { name: 'Remove row 1 from Targets', exact: true }).click();
  assert.equal(await submit.isDisabled(), true, `${flow}: removing the final required row blocks submission`);
}

test('new installation blocks submit after its last required typed-list row is removed', async (t) => {
  const { page, writes, errors } = await openDashboard(t);
  await page.getByRole('button', { name: 'New installation', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'New installation' });
  const install = dialog.getByRole('button', { name: 'Install', exact: true });
  await addCompleteAndRemoveLastRow(dialog, install, 'new installation');
  assert.equal(writes.length, 0);
  assert.deepEqual(errors, []);
});

test('catalogue install blocks submit after its last required typed-list row is removed with Run off', async (t) => {
  const { page, writes, errors } = await openDashboard(t, { route: '/settings/extensions/marketplace' });
  await page.getByRole('button', { name: 'Install calendar', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Install Calendar' });
  const install = dialog.getByRole('button', { name: 'Install', exact: true });
  await dialog.getByRole('switch', { name: 'Run' }).click();
  await addCompleteAndRemoveLastRow(dialog, install, 'catalogue install with Run off');
  assert.equal(writes.length, 0);
  assert.deepEqual(errors, []);
});

test('catalogue version change clears removed required typed-list errors and stale settings', async (t) => {
  const versions = [
    {
      ...catalogueEntry.versions[0],
      version: '1.0.0',
      settings: [
        { key: 'targets', label: 'Targets', type: 'list', required: true, items: { type: 'object', fields: [{ key: 'name', label: 'Name', type: 'string', required: true }] } },
        { key: 'shared', label: 'Shared', type: 'string' },
      ],
    },
    {
      ...catalogueEntry.versions[0],
      version: '2.0.0',
      settings: [{ key: 'shared', label: 'Shared', type: 'string' }],
    },
  ];
  const catalogue = { ...catalogueEntry, latest: '1.0.0', versions };
  const { page, writes, errors } = await openDashboard(t, { route: '/settings/extensions/marketplace', catalogue });
  await page.getByRole('button', { name: 'Install calendar' }).click();
  const dialog = page.getByRole('dialog', { name: 'Install Calendar' });
  const install = dialog.getByRole('button', { name: 'Install', exact: true });

  await dialog.getByLabel('Shared').fill('carry-forward');
  await dialog.getByRole('button', { name: 'Add row to Targets' }).click();
  await dialog.getByRole('group', { name: 'Targets 1' }).getByLabel('Name', { exact: true }).fill('worker');
  assert.equal(await install.isDisabled(), false, 'complete typed-list row is valid');
  await dialog.getByRole('button', { name: 'Remove row 1 from Targets' }).click();
  assert.equal(await install.isDisabled(), true, 'removing the last required typed-list row makes the old version invalid');

  await dialog.getByLabel('Version').click();
  await page.getByRole('option', { name: '2.0.0', exact: true }).click();
  assert.equal(await dialog.getByLabel('Shared').inputValue(), 'carry-forward', 'shared current-version value is retained');
  assert.equal(await install.isDisabled(), false, 'removed version fields no longer block install');

  await install.click();
  await dialog.waitFor({ state: 'hidden' });
  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].body.settings, { shared: 'carry-forward' }, 'request includes only settings declared by the selected version');
  assert.deepEqual(errors, []);
});

test('blank typed-list scalar rows stay editable and block save until each value is completed', async (t) => {
  const scalarLists = {
    ...installation,
    settings: { retries: '[]', mode: '[]', names: '[]' },
    settings_schema: [
      { key: 'retries', label: 'Retries', type: 'list', items: { type: 'number' } },
      { key: 'mode', label: 'Mode', type: 'list', items: { type: 'select', options: ['fast', 'safe'] } },
      { key: 'names', label: 'Names', type: 'list', items: { type: 'string' } },
    ],
  };
  const { page, writes, errors } = await openDashboard(t, { extension: scalarLists });
  await page.getByRole('button', { name: 'Settings for calendar', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings for calendar' });
  const save = dialog.getByRole('button', { name: 'Save and restart', exact: true });

  for (const label of ['Retries', 'Mode', 'Names']) {
    await dialog.getByRole('button', { name: `Add row to ${label}`, exact: true }).click();
    await dialog.getByRole('alert').filter({ hasText: new RegExp(`${label} row 1`, 'i') }).waitFor();
    assert.equal(await dialog.getByRole('button', { name: 'Repair value', exact: true }).count(), 0, `${label} blank row is not malformed`);
    assert.equal(await save.isDisabled(), true, `${label} blank row blocks save`);
  }

  const retries = dialog.getByLabel('Retries 1', { exact: true });
  const mode = dialog.getByRole('group', { name: 'Mode 1', exact: true }).getByRole('combobox');
  const name = dialog.getByLabel('Names 1', { exact: true });
  assert.equal(await retries.isVisible(), true);
  assert.equal(await mode.isVisible(), true);
  assert.equal(await name.isVisible(), true);
  await retries.fill('6');
  await mode.click();
  await page.getByRole('option', { name: 'safe', exact: true }).click();
  await name.fill('worker');
  await dialog.getByRole('alert').waitFor({ state: 'hidden' });
  assert.equal(await save.isDisabled(), false);
  await save.click();

  assert.equal(writes.length, 1);
  assert.deepEqual(writes[0].body.settings, { retries: '[6]', mode: '["safe"]', names: '["worker"]' });
  assert.deepEqual(errors, []);
});

test('existing settings edit blocks save after its last required typed-list row is removed', async (t) => {
  const { page, writes, errors } = await openDashboard(t, { extension: layoutInstallation });
  await page.getByRole('button', { name: 'Settings for calendar', exact: true }).click();
  const dialog = page.getByRole('dialog', { name: 'Settings for calendar' });
  const save = dialog.getByRole('button', { name: 'Save and restart', exact: true });
  await addCompleteAndRemoveLastRow(dialog, save, 'existing settings edit');
  assert.equal(writes.length, 0);
  assert.deepEqual(errors, []);
});
