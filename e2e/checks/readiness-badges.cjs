// Repositories and connections say what stops them serving work: the seeded
// repository has no connection, and the seeded connection's forge is not enabled.
module.exports = async ({ page, go, shot }) => {
  await go('/org/repositories');
  await page.getByText('acme/widgets', { exact: true }).first().waitFor();
  await page.getByText('No connection', { exact: true }).waitFor();
  await shot('repositories');

  await go('/org/connections');
  await page.getByText('github.com', { exact: true }).first().waitFor();
  await page.getByText('Forge not enabled', { exact: true }).waitFor();
  await shot('connections');
};
