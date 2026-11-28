// Real local API records; workflow edits stay unsaved and the test agent retires.
const assert = require('node:assert/strict');
module.exports = async ({ page, go, shot }) => {
  const base = process.env.ARCHIE_E2E_URL || 'http://localhost:5173';
  const headers = { 'X-Archie-CSRF': '1', Origin: base };
  let agent;
  const command = async (name, display_name = '') => {
    const response = await page.request.post(`${base}/api/identities/${agent.id}/${name}`, {
      headers, data: { expected_version: agent.version, display_name },
    });
    assert.equal(response.ok(), true, await response.text());
    agent = await response.json();
  };
  const openSettings = async () => {
    await go('/workflows/implement');
    const runPicker = page.getByRole('combobox', { name: 'Run shown on the canvas' });
    if (await runPicker.count()) { await runPicker.click(); await page.getByRole('option', { name: 'Definition', exact: true }).click(); }
    await page.locator('.vue-flow__node').filter({ hasText: 'Workflow' }).first().click();
    return page.getByRole('combobox', { name: 'Execution identity', exact: true });
  };
  try {
    const created = await page.request.post(`${base}/api/identities`, {
      headers, data: { display_name: `E2E execution agent ${Date.now()}`, kind: 'bot' },
    });
    assert.equal(created.ok(), true, await created.text());
    agent = await created.json();
    const trigger = await openSettings();
    await page.waitForFunction(() => !document.querySelector('[aria-label="Execution identity"]')?.hasAttribute('disabled'));
    await trigger.click();
    await page.getByRole('option', { name: agent.display_name, exact: true }).click();
    assert.match(await trigger.innerText(), new RegExp(agent.display_name));
    await shot('named-execution-identity');
    await command('rename', agent.display_name + ' renamed');
    await page.reload();
    const renamed = await openSettings();
    await page.waitForFunction(() => !document.querySelector('[aria-label="Execution identity"]')?.hasAttribute('disabled'));
    await renamed.click();
    await page.getByRole('option', { name: agent.display_name, exact: true }).waitFor();
    await page.keyboard.press('Escape');
    await command('suspend');
    await page.reload();
    const suspended = await openSettings();
    await page.waitForFunction(() => !document.querySelector('[aria-label="Execution identity"]')?.hasAttribute('disabled'));
    await suspended.click();
    assert.equal(await page.getByRole('option', { name: agent.display_name, exact: true }).and(page.locator(':not([data-disabled])')).count(), 0);
  } finally {
    if (agent && agent.lifecycle !== 'retired') await command('retire');
  }
};
