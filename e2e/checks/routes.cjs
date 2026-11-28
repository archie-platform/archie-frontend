// Every static route loads without errors, renders, and shows no text with
// stray leading, trailing or doubled spaces.
const { staticRoutes } = require('./helpers/routes.cjs');

module.exports = async ({ page, go, shot, fail }) => {
  const stray = new Map();
  for (const r of staticRoutes()) {
    await go(r);
    await shot(r);
    // Log lines are data, not copy.
    if (r === '/logs') continue;
    const bad = await page.evaluate(() => [...document.querySelectorAll('body *')]
      .filter((el) => !el.children.length && !el.closest('pre,code,textarea,.xterm') && el.getClientRects().length && !getComputedStyle(el).whiteSpace.startsWith('pre'))
      .map((el) => el.textContent)
      .filter((t) => t.trim() && (t !== t.trim() || /  /.test(t.trim()))));
    for (const t of bad) {
      const key = JSON.stringify(t.length > 60 ? t.slice(0, 60) + '…' : t);
      stray.set(key, (stray.get(key) || new Set()).add(r));
    }
  }
  for (const [text, where] of stray) fail(`stray whitespace ${text} on ${[...where].join(', ')}`);
};
