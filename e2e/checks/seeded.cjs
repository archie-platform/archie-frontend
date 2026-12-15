// The seed (e2e/seed.sh) is visible where an operator would look for it: a
// source with its event type, mapping, armed trigger, captured delivery and
// the run the trigger started.
module.exports = async ({ page, go, shot, skip }) => {
  const rowsOf = (route, text, label) => async () => {
    await go(route);
    const row = page.locator('tbody tr').filter({ hasText: text }).first();
    await row.waitFor({ timeout: 10000 });
    await shot(label);
  };
  await go('/');
  const base = new URL(page.url()).origin;
  const sources = await (await page.request.get(`${base}/api/sources`)).json();
  if (!sources.some((s) => s.label === 'e2e-hook')) skip('run e2e/seed.sh against this stack first');
  await rowsOf('/events/sources', 'e2e-hook', 'sources')();
  await rowsOf('/events/triggers', 'e2e-ping', 'triggers')();
  await rowsOf('/events/mappings', 'e2e-ping', 'mappings')();
  await rowsOf('/events', 'e2e-hook', 'events')();
  await rowsOf('/events/inspector', 'e2e-hook', 'inspector')();
  await rowsOf('/runs', 'investigate', 'runs')();
};
