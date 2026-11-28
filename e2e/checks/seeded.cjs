// The seed (e2e/seed.sh) is visible where an operator would look for it.
module.exports = async ({ page, go, shot }) => {
  await go('/tasks');
  await page.getByText('Fix flaky login test').first().waitFor({ timeout: 10000 });
  await shot('tasks');
  await go('/events');
  await page.getByText('e2e-hook').first().waitFor({ timeout: 10000 });
  await shot('events');
};
