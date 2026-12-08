const assert = require('node:assert/strict');
const { test } = require('node:test');
const { chromium } = require('playwright');

const base = new URL(process.argv[2]).origin;
const destinations = [
  ['Extensions', '/settings/extensions'],
  ['Extension packages', '/settings/extensions/packages'],
  ['Extension marketplace', '/settings/extensions/marketplace'],
];

async function dashboard(t, width, sections = {}) {
  const browser = await chromium.launch({ executablePath: process.env.CHROME_BIN });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width, height: 844 }, hasTouch: width < 700, isMobile: width < 700 });
  page.setDefaultTimeout(5000);
  await page.route('**/*', async (route) => {
    const request = route.request();
    const url = new URL(request.url());
    if (url.origin !== base) return route.abort();
    if (!url.pathname.startsWith('/api/')) return route.continue();
    if (url.pathname === '/api/stream') return route.fulfill({ status: 200, contentType: 'text/event-stream', body: ': ready\n\n' });
    const data = {
      '/api/auth/status': { setup_required: false, user: { id: 'operator', display_name: 'Operator', kind: 'operator' }, instance: 'archie' },
      '/api/authentication': { public_url: base },
      '/api/capabilities': { sections: { chat: false, ...sections } },
      '/api/orgs': { orgs: [], current: '', instance_admin: true },
      '/api/alerts': { alerts: [] },
      '/api/approvals': [],
      '/api/runs': [],
      '/api/credentials': [],
      '/api/extensions': [],
      '/api/packages': [],
      '/api/extensions/catalogue': [],
      '/api/extensions/catalogue-source': { configured: false },
    };
    return route.fulfill({ json: data[url.pathname] ?? {} });
  });
  return page;
}

async function openInstance(page, width) {
  if (width > 700) {
    const trigger = page.locator('aside[aria-label="Primary navigation"]').getByRole('button', { name: 'Instance' });
    await trigger.focus();
    await page.keyboard.press('Enter');
  } else {
    await page.getByRole('button', { name: 'Sections', exact: true }).tap();
    await page.getByRole('menuitem', { name: 'Instance', exact: true }).tap();
  }
  const menu = page.getByRole('menu').last();
  await menu.waitFor({ state: 'visible' });
  await menu.evaluate((el) => Promise.all(el.getAnimations().map((animation) => animation.finished.catch(() => {}))));
  return menu;
}

test('instance navigation reaches each extension page on desktop and phone', async (t) => {
  for (const width of [1440, 390]) {
    const page = await dashboard(t, width);
    await page.goto(new URL('/settings/extensions', base).href);
    assert.equal(await page.locator('#config-sidebar').count(), 0);
    for (const [label, path] of destinations) {
      const menu = await openInstance(page, width);
      const current = new URL(page.url()).pathname;
      const currentItem = destinations.find(([, destination]) => destination === current);
      if (currentItem) assert.equal(await menu.getByRole('menuitem', { name: currentItem[0], exact: true }).getAttribute('aria-current'), 'page');
      const item = menu.getByRole('menuitem', { name: label, exact: true });
      const box = await item.boundingBox();
      assert(box && box.x >= 0 && box.y >= 0 && box.x + box.width <= width && box.y + box.height <= 844, `${label} is in the viewport`);
      if (width > 700) await item.click();
      else await item.tap();
      await page.waitForURL(new URL(path, base).href);
    }
    await page.close();
  }
});

test('collapsed navigation keeps the instance menu keyboard accessible', async (t) => {
  const page = await dashboard(t, 1440);
  await page.goto(new URL('/settings/extensions', base).href);
  await page.getByRole('button', { name: 'Collapse navigation' }).click();
  const menu = await openInstance(page, 1440);
  await page.keyboard.press('ArrowDown');
  assert.equal(await menu.getByRole('menuitem', { name: 'Shared memory', exact: true }).evaluate((el) => el === document.activeElement), true);
  await page.keyboard.press('Escape');
  await menu.waitFor({ state: 'hidden' });
  assert.equal(await page.getByRole('button', { name: 'Instance', exact: true }).evaluate((el) => el === document.activeElement), true);
});

test('unavailable instance pages stay out of the navigation', async (t) => {
  const page = await dashboard(t, 1440, { extension_catalogue: false });
  await page.goto(new URL('/settings/models', base).href);
  const menu = await openInstance(page, 1440);
  for (const [label] of destinations) assert.equal(await menu.getByRole('menuitem', { name: label, exact: true }).count(), 0);
});
