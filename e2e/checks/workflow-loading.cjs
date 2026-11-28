const assert = require('node:assert/strict');
module.exports = async ({ page, go, shot }) => {
  await page.route('**/api/control-plane/resources/workflow-definitions', async route => {
    await new Promise(resolve => setTimeout(resolve, 2200));
    await route.continue();
  });
  await go('/workflows');
  assert.equal(await page.getByText('No workflows', { exact: true }).count(), 0, 'loading presented as empty');
  await page.getByText('Loading workflows…', { exact: true }).waitFor({ state: 'hidden' });
  await page.getByRole('link', { name: /^implement/ }).click();
  assert.equal(await page.getByText(/workflow implement has no steps/).count(), 0, 'late definition left an empty canvas');
  await page.locator('.vue-flow__node').filter({ hasText: 'Repository' }).first().waitFor();
  await shot('loaded');
};
