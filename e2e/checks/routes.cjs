// Every static route loads without a console or page error, renders a heading,
// fits 1440 without sideways scroll, and shows no text with stray leading,
// trailing or doubled spaces.
const { staticRoutes } = require('./helpers/routes.cjs');

module.exports = async ({ page, go, shot, fail, tolerate }) => {
  // The extension catalogue is unreachable on an offline dev stack; the
  // marketplace catches it and renders a failure, which is its own check.
  tolerate(/extensions\/catalogue/);

  for (const route of staticRoutes()) {
    await go(route);
    await shot(route);
    const info = await page.evaluate(() => {
      const stray = [...document.querySelectorAll('body *')]
        .filter((el) => !el.children.length && !el.closest('pre,code,textarea,.xterm') && el.getClientRects().length && !getComputedStyle(el).whiteSpace.startsWith('pre'))
        .map((el) => el.textContent)
        .filter((t) => t.trim() && (t !== t.trim() || /  /.test(t.trim())))
        .map((t) => (t.length > 60 ? t.slice(0, 60) + '…' : t));
      return {
        stray: [...new Set(stray)],
        sideways: document.documentElement.scrollWidth > window.innerWidth + 1,
        h1: document.querySelector('h1')?.textContent?.trim() || '',
      };
    });
    for (const text of info.stray) fail(`${route}: stray whitespace in ${JSON.stringify(text)}`);
    if (info.sideways) fail(`${route}: scrolls sideways at 1440`);
    if (!info.h1) fail(`${route}: renders no h1`);
  }
};
