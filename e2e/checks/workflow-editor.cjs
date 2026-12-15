// The workflow list opens a workflow's editor, the editor renders its script,
// and the run menu opens from the page.
module.exports = async ({ page, go, shot, fail, settled }) => {
  await go('/workflows');
  await page.getByRole('link', { name: 'investigate' }).first().click();
  await page.waitForURL(/\/workflows\/[0-9a-f-]+$/);
  await page.getByRole('button', { name: /^Run / }).first().waitFor({ timeout: 15000 });
  await settled();

  const script = await page.locator('body').innerText();
  if (!script.includes('workflow({')) fail('the editor does not render the workflow script');
  if (/\\n\s*\n/.test(script)) fail('the editor shows the script as escaped JSON');
  await shot('editor');

  await page.getByRole('button', { name: /^Run / }).first().click();
  const dialog = page.getByRole('dialog');
  await dialog.first().waitFor({ timeout: 5000 });
  await shot('run-dialog');
  const title = await dialog.first().getAttribute('aria-labelledby');
  const label = title ? await page.locator(`#${title}`).innerText().catch(() => '') : '';
  if (!label && !(await dialog.first().getAttribute('aria-label'))) fail('the run dialog has no accessible name');
  await page.keyboard.press('Escape');
  await dialog.first().waitFor({ state: 'hidden', timeout: 5000 });
};
