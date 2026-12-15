// The access decisions table fits the page at 1440 without scrolling a card
// sideways: its columns are the ones an operator compares.
module.exports = async ({ page, go, shot, fail, settled }) => {
  await go('/org/decisions');
  await settled();
  const rows = page.locator('tbody tr');
  await rows.first().waitFor({ timeout: 10000 }).catch(() => fail('no access decisions rendered'));
  await shot('decisions');

  const info = await page.evaluate(() => {
    const pageScroll = document.documentElement.scrollWidth > window.innerWidth + 1;
    const scrollers = [...document.querySelectorAll('*')]
      .filter((el) => el.getClientRects().length && el.clientWidth > 1 && el.clientHeight > 1)
      .filter((el) => {
        const overflowX = getComputedStyle(el).overflowX;
        return (overflowX === 'auto' || overflowX === 'scroll') && el.scrollWidth > el.clientWidth + 1;
      })
      .map((el) => `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 40)} (${el.scrollWidth} > ${el.clientWidth})`);
    return { pageScroll, scrollers };
  });
  if (info.pageScroll) fail('the decisions page scrolls sideways at 1440');
  for (const s of info.scrollers) fail(`a container scrolls sideways at 1440: ${s}`);

  const text = await page.locator('body').innerText();
  if (!/allowed|denied/i.test(text)) fail('no decision outcome rendered');
};
