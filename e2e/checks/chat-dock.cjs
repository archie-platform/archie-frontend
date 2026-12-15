// The chat dock opens in a pinned split beside the page, not over it: at 1440
// the page content ends where the dock begins. Hiding closes it, the topbar
// button reopens it, and the open dock at 390 does not scroll the page.
module.exports = async ({ page, go, shot, fail, settled }) => {
  const dock = page.getByRole('complementary', { name: 'Chat with Archie' });
  const open = page.getByRole('button', { name: /Chat with Archie|Hide chat/ }).first();

  await go('/');
  await settled();
  if (!(await dock.isVisible())) {
    await open.click();
    await settled();
  }
  if (!(await dock.isVisible())) fail('the chat dock did not open');
  await shot('open');

  const gap = await page.evaluate(() => {
    const dockEl = document.querySelector('[aria-label="Chat with Archie"]');
    const mainEl = document.querySelector('main');
    if (!dockEl || !mainEl) return null;
    const d = dockEl.getBoundingClientRect();
    const m = mainEl.getBoundingClientRect();
    return { dockLeft: Math.round(d.left), mainRight: Math.round(m.right), overlaps: m.right > d.left + 1 && m.left < d.right - 1 };
  });
  if (!gap) fail('the dock or the page content is missing');
  else if (gap.overlaps) fail(`the dock covers page content: content ends at ${gap.mainRight}, dock starts at ${gap.dockLeft}`);

  await page.getByRole('button', { name: 'Hide conversation' }).click();
  await settled();
  if (await dock.isVisible()) fail('Hide conversation left the dock open');
  await open.click();
  await settled();
  if (!(await dock.isVisible())) fail('the dock did not reopen');

  await page.setViewportSize({ width: 390, height: 844 });
  await page.waitForTimeout(300);
  const overflow = await page.evaluate(() => document.documentElement.scrollWidth > window.innerWidth + 1);
  if (overflow) fail('the dock open at 390 scrolls the page sideways');
  await shot('phone');
};
