// Controls carry accessible names, tables carry column headers, and a dialog
// names itself and closes on Escape.
module.exports = async ({ page, go, shot, fail, settled }) => {
  const unnamedControls = async (route) => {
    await go(route);
    const unnamed = await page.evaluate(() =>
      [...document.querySelectorAll('button,a[href],input,select,[role=combobox],[role=tab]')]
        .filter((el) => el.getClientRects().length)
        .filter((el) => {
          const name = (el.getAttribute('aria-label') || '').trim()
            || (el.getAttribute('aria-labelledby') || '').split(/\s+/).map((id) => document.getElementById(id)?.textContent || '').join(' ').trim()
            || (el.textContent || '').trim()
            || (el.getAttribute('title') || '').trim()
            || (el.getAttribute('placeholder') || '').trim();
          return !name;
        })
        .map((el) => `${el.tagName.toLowerCase()} ${String(el.className).slice(0, 40)}`),
    );
    for (const control of [...new Set(unnamed)]) fail(`${route}: control without an accessible name: ${control}`);
  };

  for (const route of ['/workflows', '/events/sources', '/runs', '/org/decisions']) await unnamedControls(route);

  await go('/runs');
  const unscoped = await page.evaluate(() =>
    [...document.querySelectorAll('th')].filter((th) => th.getAttribute('scope') !== 'col').length,
  );
  if (unscoped) fail(`${unscoped} table header cells have no scope="col"`);

  await go('/workflows');
  await page.getByRole('button', { name: /New workflow/ }).first().click();
  const dialog = page.getByRole('dialog').first();
  await dialog.waitFor({ timeout: 5000 });
  await settled();
  await shot('new-workflow-dialog');
  const labelled = await page.evaluate(() => {
    const d = document.querySelector('[role=dialog]');
    if (!d) return false;
    const ids = (d.getAttribute('aria-labelledby') || '').split(/\s+/).filter(Boolean);
    return Boolean(d.getAttribute('aria-label')) || ids.some((id) => (document.getElementById(id)?.textContent || '').trim());
  });
  if (!labelled) fail('the dialog has no accessible name');
  await page.keyboard.press('Escape');
  await page.getByRole('dialog').first().waitFor({ state: 'hidden', timeout: 5000 });
};
