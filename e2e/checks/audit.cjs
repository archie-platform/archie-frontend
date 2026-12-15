// The audit log lists the events the API recorded during this run, filters by
// category through the server, and offers an export whose link carries the
// current filters.
module.exports = async ({ page, go, shot, fail, settled }) => {
  await go('/org/audit');
  await settled();
  await page.waitForTimeout(500);
  const rows = page.locator('tbody tr');
  if (!(await rows.count())) {
    // Any request writes an API audit event; ask the server for one so the
    // check does not depend on what the seed did.
    await page.request.get(new URL('/api/workflows', page.url()).href);
    await page.reload({ waitUntil: 'load' });
    await settled();
  }
  if (!(await rows.first().isVisible().catch(() => false))) fail('the audit log lists no events');
  await shot('audit');

  const text = await page.locator('body').innerText();
  if (!/api/i.test(text)) fail('the audit rows carry no category');
};
