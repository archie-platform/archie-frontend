const assert = require('node:assert/strict');

module.exports = async ({ page, go, shot }) => {
  // An isolated catalogue entry keeps the check independent of the live source.
  await page.route('**/api/extensions/catalogue', route => route.fulfill({ json: [{
    name: 'preview-extension', display_name: 'Preview extension', description: 'An extension to preview.',
    contract: 'workflow', group: 'platform', latest: '1.0.0', default_version: '1.0.0',
    versions: [{ version: '1.0.0', digest: 'preview-digest', registered: true, settings: [] }],
  }] }));
  await page.setViewportSize({ width: 390, height: 600 });
  await go('/settings/extensions?tab=marketplace');
  const opener = page.getByRole('button', { name: 'Details for Preview extension' });
  const preview = page.getByRole('dialog', { name: 'Preview extension' });
  const version = preview.getByRole('combobox', { name: 'Version' });
  const close = preview.getByRole('button', { name: 'Close' });

  await opener.click();
  await page.keyboard.press('Tab');
  await page.keyboard.press('Shift+Tab');
  assert.ok(await version.evaluate(el => el === document.activeElement));
  await shot('version-focus');
  const { clearance, ring } = await version.evaluate(el => {
    let scroll = el.parentElement;
    while (getComputedStyle(scroll).overflowY !== 'auto') scroll = scroll.parentElement;
    const bounds = scroll.getBoundingClientRect();
    const field = el.getBoundingClientRect();
    const css = getComputedStyle(el);
    return {
      clearance: Math.min(field.left - bounds.left, bounds.left + scroll.clientWidth - field.right),
      ring: Math.max(3, parseFloat(css.outlineWidth) + parseFloat(css.outlineOffset)),
    };
  });
  assert.ok(clearance + 0.1 >= ring, `Version focus ring: ${clearance}px clearance for ${ring}px ring`);

  await page.keyboard.press('Space');
  const options = page.getByRole('listbox');
  await options.waitFor();
  await page.keyboard.press('Escape');
  await options.waitFor({ state: 'hidden' });
  await preview.waitFor();
  await page.keyboard.press('Escape');
  await preview.waitFor({ state: 'detached' });
  assert.ok(await opener.evaluate(el => el === document.activeElement));

  await opener.click();
  await close.click();
  await preview.waitFor({ state: 'detached' });
  assert.ok(await opener.evaluate(el => el === document.activeElement));
};
