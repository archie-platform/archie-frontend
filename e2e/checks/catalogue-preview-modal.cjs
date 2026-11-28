const assert = require('node:assert/strict');

module.exports = async ({ page, go, shot }) => {
  // An isolated catalogue entry keeps the check independent of the live source.
  const none = { egress: [], env: [], credentials: [] };
  const entryVersion = (version, extra) => ({ version, digest: `sha256:${version}`, registered: true, settings: [], grants: none, changes: [], compatible: true, added_grants: none, added_settings: [], ...extra });
  await page.route('**/api/extensions/catalogue', route => route.fulfill({ json: [{
    name: 'preview-extension', display_name: 'Preview extension', description: 'An extension to preview.',
    contract: 'workflow', group: 'platform', latest: '1.1.0', default_version: '1.0.0', installed: true, update_available: true,
    versions: [
      entryVersion('1.0.0'),
      entryVersion('1.1.0', { changes: [{ kind: 'added', text: 'A new option.' }], grants: { ...none, credentials: ['ssh'] }, added_grants: { ...none, credentials: ['ssh'] } }),
    ],
  }] }));
  await page.setViewportSize({ width: 390, height: 600 });
  await go('/settings/extensions/marketplace');
  const opener = page.getByRole('button', { name: 'Details for Preview extension' });
  const preview = page.getByRole('dialog', { name: 'Preview extension' });

  await opener.click();
  assert.equal(await preview.getByRole('tab', { selected: true }).innerText().then(text => text.split('\n')[0]), 'Changes');
  await preview.getByText('New credential: ssh').first().waitFor();
  await shot('changes');

  await preview.getByRole('tab', { name: /^Authority/ }).click();
  const version = preview.getByRole('combobox', { name: 'Version shown' });
  const field = await version.boundingBox();
  await version.click();
  const list = await page.getByRole('listbox').boundingBox();
  assert.ok(Math.abs(list.x - field.x) < 1 && Math.abs(list.width - field.width) < 1, 'The version list lines up with its trigger');
  await shot('version-list');
  await page.keyboard.press('Escape');
  await page.getByRole('listbox').waitFor({ state: 'hidden' });
  await preview.waitFor();
  await page.keyboard.press('Escape');
  await preview.waitFor({ state: 'detached' });
  assert.ok(await opener.evaluate(el => el === document.activeElement));
};
