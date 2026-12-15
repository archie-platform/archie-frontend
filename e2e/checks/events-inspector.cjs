// A capture keeps the source label it arrived under. Before the fix the
// inspector read the label from the live sources only, so every delivery of a
// deleted source showed "(unknown)"; the seed deletes a source after recording
// one delivery from it.
module.exports = async ({ page, go, shot, fail, settled, skip }) => {
  await go('/');
  const base = new URL(page.url()).origin;
  const captures = await (await page.request.get(`${base}/api/captures?limit=100`)).json();
  if (!captures.captures.some((c) => c.source === 'e2e-retired')) skip('run e2e/seed.sh against this stack first');

  await go('/events/inspector');
  const rows = page.locator('[data-row-key], tbody tr');
  await rows.first().waitFor({ timeout: 10000 });

  const labels = await rows.evaluateAll((els) => els.map((el) => el.textContent || ''));
  const retired = labels.filter((text) => text.includes('e2e-retired'));
  if (!retired.length) fail(`a deleted source's capture lost its label: rows = ${JSON.stringify(labels.map((t) => t.trim().slice(0, 60)))}`);
  if (labels.some((text) => text.includes('(unknown)'))) fail('a capture renders "(unknown)" for its source');

  const target = rows.filter({ hasText: 'e2e-retired' }).first();
  await target.click();
  await settled('text=PAYLOAD');
  const payload = await page.locator('pre, code').allTextContents();
  if (!payload.some((text) => text.includes('"hello"'))) fail('the capture detail does not show the payload');
  await shot('retired-source-capture');
};
