// Run against a local dashboard; every API request is intercepted.
const assert = require('node:assert/strict');
const { test } = require('node:test');
const { chromium } = require('playwright');

const base = new URL(process.argv[2]);
const entry = {
  name: 'incus',
  display_name: 'Incus',
  description: 'An installable extension.',
  contract: 'workflow',
  group: 'platform',
  latest: '1.0.0',
  installed: false,
  update_available: false,
  versions: [{
    version: '1.0.0', digest: 'sha256:test', registered: true,
    grants: { egress: [], env: [], credentials: [] },
    settings: [{ key: 'endpoint', label: 'Endpoint', required: true }],
    changes: [], compatible: true,
    added_grants: { egress: [], env: [], credentials: [] }, added_settings: [],
  }],
};

test('marketplace install failures stay visible in the dialog without losing the form', async (t) => {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(5000);
  let failures = 1;
  const installBodies = [];

  await page.route('**/api/**', async (route) => {
    const request = route.request();
    const path = new URL(request.url()).pathname;
    if (request.method() === 'POST' && path === '/api/extensions/catalogue/incus/install') {
      installBodies.push(request.postDataJSON());
      if (failures-- > 0) {
        return route.fulfill({ status: 422, contentType: 'application/problem+json', body: JSON.stringify({ detail: 'The extension is not compatible with this instance.' }) });
      }
      return route.fulfill({ json: {} });
    }
    if (request.method() !== 'GET') return route.fulfill({ status: 404 });
    const data = {
      '/api/auth/status': { setup_required: false, user: { id: 'operator', display_name: 'Operator', kind: 'operator' }, instance: 'archie' },
      '/api/authentication': { public_url: base.origin, oidc_issuer: '', oidc_client_id: '', oidc_audience: '', trusted_proxies: [] },
      '/api/capabilities': { sections: { chat: false } },
      '/api/orgs': { orgs: [], current: '', instance_admin: true },
      '/api/alerts': { alerts: [] },
      '/api/approvals': [],
      '/api/runs': [],
      '/api/credentials': [],
      '/api/extensions': [],
      '/api/packages': [],
      '/api/extensions/catalogue': [entry],
      '/api/extensions/catalogue-source': { configured: true },
    };
    return route.fulfill({ json: data[path] ?? {} });
  });

  await page.goto(new URL('/settings/extensions/marketplace', base).href);
  await page.getByRole('button', { name: 'Install incus' }).click();
  const dialog = page.getByRole('dialog', { name: 'Install Incus' });
  await dialog.getByLabel('Name').fill('kept-install-name');
  await dialog.getByLabel('Endpoint').fill('preserved-setting');
  await dialog.getByRole('button', { name: 'Install', exact: true }).click();

  const message = 'The extension is not compatible with this instance.';
  await dialog.getByRole('alert').filter({ hasText: message }).waitFor({ timeout: 2500 });
  assert.equal(await dialog.getByLabel('Name').inputValue(), 'kept-install-name');
  assert.equal(await dialog.getByLabel('Endpoint').inputValue(), 'preserved-setting');
  assert.equal(await dialog.isVisible(), true);
  assert.deepEqual(installBodies[0], {
    version: '1.0.0', scope: 'instance', installation: 'kept-install-name',
    settings: { endpoint: 'preserved-setting' }, credentials: {}, enabled: true,
  });

  await dialog.getByRole('button', { name: 'Install', exact: true }).click();
  await dialog.waitFor({ state: 'detached' });
  assert.equal(installBodies.length, 2);
  assert.deepEqual(installBodies[1], installBodies[0]);
});
