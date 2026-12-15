// Every static route fits a 390x844 phone width without horizontal scroll or
// a control clipped past the viewport edge.
const { staticRoutes } = require('./helpers/routes.cjs');

module.exports = async ({ page, go, shot, fail, tolerate }) => {
  tolerate(/extensions\/catalogue/);
  await page.setViewportSize({ width: 390, height: 844 });

  for (const route of staticRoutes()) {
    await go(route);
    const overflow = await page.evaluate(() => {
      const width = window.innerWidth;
      const { scrollWidth } = document.documentElement;
      const clipped = [...document.querySelectorAll('button,a,input,select,[role=tab],[role=combobox]')]
        .filter((el) => el.getClientRects().length)
        .filter((el) => {
          // A control inside a strip or table that scrolls sideways on purpose
          // is reachable by scrolling that strip; only one clipped by the page
          // is a defect.
          for (let parent = el.parentElement; parent; parent = parent.parentElement) {
            const style = getComputedStyle(parent);
            if ((style.overflowX === 'auto' || style.overflowX === 'scroll') && parent.scrollWidth > parent.clientWidth) return false;
          }
          return true;
        })
        .map((el) => ({ el, box: el.getBoundingClientRect() }))
        .filter(({ box }) => box.right > width + 1 || box.left < -1)
        .map(({ el }) => `${el.tagName.toLowerCase()} ${JSON.stringify((el.textContent || el.getAttribute('aria-label') || '').trim().slice(0, 30))}`);
      return { scrollWidth, width, clipped: [...new Set(clipped)].slice(0, 5) };
    });
    if (overflow.scrollWidth > overflow.width + 1) {
      fail(`${route}: scrolls sideways on a phone (${overflow.scrollWidth} > ${overflow.width})`);
    }
    for (const control of overflow.clipped) fail(`${route}: control outside the viewport: ${control}`);
    await shot(route);
  }
};
