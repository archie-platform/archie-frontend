// The parameterised detail routes from the IA map, which the generated page
// catalogue cannot list, so the static routes sweep never visits them. Each
// must render a heading, fit 1440 without sideways scroll, and produce no
// console or page error (the harness telemetry catches those globally).
//
// The mocked stack serves empty or minimal shapes for these ids, so detail
// pages render their not-found or empty states here; the check guards that
// those states render cleanly rather than crashing.
const DETAIL_ROUTES = [
  '/runs/00000000-0000-4000-8000-000000000001',
  '/alerts/00000000-0000-4000-8000-000000000001',
  '/proposals/00000000-0000-4000-8000-000000000001',
  '/workflows/00000000-0000-4000-8000-000000000001',
  '/controls/guards/00000000-0000-4000-8000-000000000001',
  '/controls/action-types/00000000-0000-4000-8000-000000000001',
  '/org/members/mock-user',
];

module.exports = async ({ page, go, shot, fail, tolerate }) => {
  // An unknown id answers 404 by design, mocked and live; the check guards that
  // the not-found states render cleanly, so those 404s are expected. The pattern
  // names the status and the detail path, so a crash or a 500 still fails.
  tolerate(
    (candidate) =>
      /\b404\b/.test(candidate) && /\/api\/(runs|proposals|alerts|workflows|action-types)\/[^/?#]+/.test(candidate),
  );
  for (const route of DETAIL_ROUTES) {
    await go(route);
    await shot(route.replaceAll('/', '_'));
    const info = await page.evaluate(() => ({
      sideways: document.documentElement.scrollWidth > window.innerWidth + 1,
      headings: [...document.querySelectorAll('h1, h2')]
        .map((h) => h.textContent.trim())
        .filter(Boolean),
    }));
    if (info.sideways) fail(`${route}: scrolls sideways at 1440`);
    if (!info.headings.length) fail(`${route}: renders no heading`);
  }
};
