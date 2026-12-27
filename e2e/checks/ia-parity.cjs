// Cross-surface navigation and information architecture parity check.
// Compares entries across AppSidebar, SectionCrumb, the Ctrl+K command palette,
// and breadcrumb vs h1 on top-level routes, emitting an iaParity matrix.
const fs = require('fs');
const path = require('path');

const UNLISTED_PATHS = new Set(['/account', '/account/appearance', '/memory']);
const LABEL_ALIASES = new Map([
  ['Overview', ['/org']],
  ['Organisation Settings', ['/org']],
  ['Organisation', ['/org']],
]);

function normalizeText(value) {
  return String(value || '').replace(/\s+/g, ' ').trim();
}

function normalizeKey(value) {
  return normalizeText(value).toLowerCase();
}

function loadPageCatalogue() {
  const file = path.join(__dirname, '../../pages/pages.json');
  try {
    return JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    return [];
  }
}

function buildLabelIndex(catalogue, sidebarEntries, switcherEntries) {
  const byLabel = new Map();
  const add = (label, routePath) => {
    const key = normalizeKey(label);
    if (!key || !routePath) return;
    if (!byLabel.has(key)) byLabel.set(key, []);
    const list = byLabel.get(key);
    if (!list.includes(routePath)) list.push(routePath);
  };
  for (const page of catalogue) add(page.label, page.path);
  for (const entry of sidebarEntries) add(entry.label, entry.path);
  for (const entry of switcherEntries) add(entry.label, entry.path);
  for (const [alias, paths] of LABEL_ALIASES.entries()) {
    for (const p of paths) add(alias, p);
  }
  return byLabel;
}

function resolvePalettePaths(items, labelIndex) {
  const used = new Set();
  return items.map((item) => {
    if (item.dataValue && item.dataValue.startsWith('page:')) {
      const direct = item.dataValue.slice('page:'.length);
      used.add(direct);
      return { ...item, path: direct, resolvedBy: 'data-value' };
    }
    const candidates = labelIndex.get(normalizeKey(item.label)) || [];
    if (candidates.length === 1) {
      used.add(candidates[0]);
      return { ...item, path: candidates[0], resolvedBy: 'label' };
    }
    if (candidates.length > 1) {
      const unused = candidates.filter((p) => !used.has(p));
      const picked = unused.length === 1 ? unused[0] : (unused[0] || candidates[0]);
      used.add(picked);
      return { ...item, path: picked, resolvedBy: 'ambiguous-label', candidates };
    }
    return { ...item, path: null, resolvedBy: 'unresolved' };
  });
}

function findOrderInversions(orderedA, orderedB) {
  const posB = new Map();
  orderedB.forEach((p, idx) => posB.set(p, idx));
  const shared = orderedA.filter((p) => posB.has(p));
  const inversions = [];
  for (let i = 0; i < shared.length; i++) {
    for (let j = i + 1; j < shared.length; j++) {
      const a = shared[i];
      const b = shared[j];
      if (posB.get(a) > posB.get(b)) {
        inversions.push([a, b]);
      }
    }
  }
  return inversions;
}

async function extractSidebar(page) {
  const aside = page.locator('aside[aria-label="Primary navigation"]');
  await aside.waitFor({ timeout: 10000 });

  const expandBtn = aside.locator('button[aria-label="Expand navigation"]');
  if (await expandBtn.isVisible().catch(() => false)) {
    await expandBtn.click();
    await page.waitForTimeout(200);
  }

  const settingsBtn = aside.locator('button[aria-controls="sidebar-settings"]');
  if (await settingsBtn.count() && (await settingsBtn.getAttribute('aria-expanded')) === 'false') {
    await settingsBtn.click();
    await page.waitForTimeout(150);
  }

  const extBtn = aside.locator('button[aria-controls="sidebar-extensions"]');
  const extInitiallyOpen = await extBtn.count()
    ? (await extBtn.getAttribute('aria-expanded')) === 'true'
    : false;
  if (await extBtn.count() && !extInitiallyOpen) {
    await extBtn.click();
    await page.waitForTimeout(300);
    await aside.locator('#sidebar-extensions a').first().waitFor({ timeout: 5000 }).catch(() => {});
  }

  return page.evaluate(() => {
    const cleanText = (el) => {
      if (!el) return '';
      const clone = el.cloneNode(true);
      clone.querySelectorAll('[data-slot="badge"], svg, .sr-only').forEach((n) => n.remove());
      return clone.textContent.replace(/\s+/g, ' ').trim();
    };
    const readBadge = (el) => {
      const badge = el.querySelector('[data-slot="badge"]');
      return badge ? badge.textContent.replace(/\s+/g, ' ').trim() : null;
    };
    const root = document.querySelector('aside[aria-label="Primary navigation"] nav');
    if (!root) return [];

    const entries = [];
    let order = 0;
    const groups = [...root.children];
    for (const groupEl of groups) {
      const headingEl = groupEl.querySelector(':scope > p');
      const groupName = headingEl ? headingEl.textContent.replace(/\s+/g, ' ').trim() : null;
      const topItems = [...groupEl.querySelectorAll(':scope > ul > li')];
      for (const li of topItems) {
        const directLink = li.querySelector(':scope > a[href]');
        if (directLink) {
          const href = directLink.getAttribute('href') || '';
          const pathname = new URL(href, window.location.origin).pathname;
          entries.push({
            path: pathname,
            label: cleanText(directLink),
            group: groupName,
            parent: null,
            order: order++,
            badge: readBadge(directLink),
          });
          continue;
        }
        const trigger = li.querySelector(':scope > button[aria-controls]');
        if (trigger) {
          const parentLabel = cleanText(trigger);
          const listId = trigger.getAttribute('aria-controls');
          const subList = listId ? document.getElementById(listId) : null;
          if (subList) {
            const subLinks = [...subList.querySelectorAll('a[href]')];
            for (const subLink of subLinks) {
              const href = subLink.getAttribute('href') || '';
              const pathname = new URL(href, window.location.origin).pathname;
              entries.push({
                path: pathname,
                label: cleanText(subLink),
                group: groupName,
                parent: parentLabel,
                order: order++,
                badge: readBadge(subLink),
              });
            }
          }
        }
      }
    }
    return entries;
  });
}

async function extractSwitcher(page) {
  const trigger = page.getByRole('button', { name: 'Sections', exact: true });
  await trigger.waitFor({ timeout: 10000 });
  await trigger.click();
  const menu = page.locator('[role="menu"]').first();
  await menu.waitFor({ timeout: 5000 });
  await page.waitForTimeout(150);

  const topEntries = await menu.evaluate((menuEl) => {
    const cleanText = (el) => {
      if (!el) return '';
      const clone = el.cloneNode(true);
      clone.querySelectorAll('[data-slot="badge"], svg, .sr-only').forEach((n) => n.remove());
      return clone.textContent.replace(/\s+/g, ' ').trim();
    };
    const readBadge = (el) => {
      const badge = el.querySelector('[data-slot="badge"]');
      return badge ? badge.textContent.replace(/\s+/g, ' ').trim() : null;
    };
    const out = [];
    let currentGroup = null;
    let order = 0;
    const walk = (container) => {
      for (const child of container.children) {
        if (child.matches('[data-slot="dropdown-menu-label"]')) {
          currentGroup = child.textContent.replace(/\s+/g, ' ').trim() || null;
          continue;
        }
        if (child.matches('[data-slot="dropdown-menu-group"]')) {
          walk(child);
          continue;
        }
        if (child.matches('[data-slot="dropdown-menu-sub-trigger"], [aria-haspopup="menu"]')) {
          out.push({
            kind: 'sub',
            label: cleanText(child),
            group: currentGroup,
            order: order++,
          });
          continue;
        }
        if (child.matches('[role="menuitem"]')) {
          const anchor = child.tagName === 'A' ? child : child.querySelector('a[href]');
          const href = anchor ? anchor.getAttribute('href') : null;
          if (href) {
            out.push({
              kind: 'link',
              path: new URL(href, window.location.origin).pathname,
              label: cleanText(child),
              group: currentGroup,
              parent: null,
              order: order++,
              badge: readBadge(child),
            });
          }
        }
      }
    };
    walk(menuEl);
    return out;
  });

  const entries = [];
  let order = 0;
  for (const item of topEntries) {
    if (item.kind === 'link') {
      entries.push({
        path: item.path,
        label: item.label,
        group: item.group,
        parent: null,
        order: order++,
        badge: item.badge,
      });
      continue;
    }
    const subTrigger = menu.locator('[data-slot="dropdown-menu-sub-trigger"], [aria-haspopup="menu"]').filter({ hasText: item.label }).first();
    if (await subTrigger.isVisible().catch(() => false)) {
      await subTrigger.hover();
      await subTrigger.focus().catch(() => {});
      await page.keyboard.press('ArrowRight');
      const subContent = page.locator('[data-slot="dropdown-menu-sub-content"], [role="menu"]').nth(1);
      const opened = await subContent.waitFor({ state: 'visible', timeout: 2500 }).then(() => true).catch(() => false);
      if (opened) {
        const subItems = await subContent.evaluate((subEl, parentLabel) => {
          const cleanText = (el) => {
            if (!el) return '';
            const clone = el.cloneNode(true);
            clone.querySelectorAll('[data-slot="badge"], svg, .sr-only').forEach((n) => n.remove());
            return clone.textContent.replace(/\s+/g, ' ').trim();
          };
          const readBadge = (el) => {
            const badge = el.querySelector('[data-slot="badge"]');
            return badge ? badge.textContent.replace(/\s+/g, ' ').trim() : null;
          };
          const list = [];
          let currentGroup = null;
          for (const el of subEl.querySelectorAll('[data-slot="dropdown-menu-label"], [role="menuitem"]')) {
            if (el.matches('[data-slot="dropdown-menu-label"]')) {
              currentGroup = el.textContent.replace(/\s+/g, ' ').trim() || null;
              continue;
            }
            const anchor = el.tagName === 'A' ? el : el.querySelector('a[href]');
            const href = anchor ? anchor.getAttribute('href') : null;
            if (!href) continue;
            list.push({
              path: new URL(href, window.location.origin).pathname,
              label: cleanText(el),
              group: currentGroup,
              parent: parentLabel,
              badge: readBadge(el),
            });
          }
          return list;
        }, item.label);
        for (const sub of subItems) {
          entries.push({ ...sub, order: order++ });
        }
      }
    }
  }

  await page.keyboard.press('Escape');
  await page.waitForTimeout(150);
  return entries;
}

async function extractPalette(page, fail) {
  await page.evaluate(() => {
    if (document.activeElement && typeof document.activeElement.blur === 'function') {
      document.activeElement.blur();
    }
  });
  await page.keyboard.press('Control+k');
  const dialog = page.locator('[role="dialog"]').first();
  let opened = await dialog.waitFor({ state: 'visible', timeout: 2500 }).then(() => true).catch(() => false);
  if (!opened) {
    fail('Ctrl+K did not open the command palette');
    const jumpBtn = page.getByRole('button', { name: 'Jump to' }).first();
    if (await jumpBtn.isVisible().catch(() => false)) {
      await jumpBtn.click();
      opened = await dialog.waitFor({ state: 'visible', timeout: 3000 }).then(() => true).catch(() => false);
    }
  }
  if (!opened) {
    fail('command palette failed to open');
    return [];
  }
  await page.waitForTimeout(150);

  const items = await dialog.evaluate((dlg) => {
    const cleanText = (el) => {
      if (!el) return '';
      const clone = el.cloneNode(true);
      clone.querySelectorAll('[data-slot="badge"], svg, .sr-only').forEach((n) => n.remove());
      return clone.textContent.replace(/\s+/g, ' ').trim();
    };
    const readBadge = (el) => {
      const badge = el.querySelector('[data-slot="badge"]');
      return badge ? badge.textContent.replace(/\s+/g, ' ').trim() : null;
    };
    const out = [];
    let order = 0;
    const groups = [...dlg.querySelectorAll('[data-slot="command-group"]')];
    for (const grp of groups) {
      const headingEl = grp.querySelector('[data-slot="command-group-heading"]');
      const groupName = headingEl ? headingEl.textContent.replace(/\s+/g, ' ').trim() : null;
      if (groupName && groupName.toLowerCase() !== 'pages') continue;
      for (const item of grp.querySelectorAll('[data-slot="command-item"], [role="option"]')) {
        if (item.getAttribute('hidden') !== null) continue;
        out.push({
          label: cleanText(item),
          dataValue: item.getAttribute('data-value') || null,
          group: groupName,
          parent: null,
          order: order++,
          badge: readBadge(item),
        });
      }
    }
    return out;
  });

  await page.keyboard.press('Escape');
  await dialog.waitFor({ state: 'hidden', timeout: 3000 }).catch(() => {});
  return items;
}

async function run({ page, go, shot, fail, warn, collectPageHealth, setIaParity }) {
  const catalogue = loadPageCatalogue();

  await go('/');
  const sidebarEntries = await extractSidebar(page);
  await shot('sidebar');

  await go('/');
  const switcherEntries = await extractSwitcher(page);
  const rawPaletteEntries = await extractPalette(page, fail);

  if (!sidebarEntries.length) fail('could not extract navigation entries from AppSidebar');
  if (!switcherEntries.length) fail('could not extract navigation entries from SectionCrumb switcher');
  if (!rawPaletteEntries.length) fail('could not extract page entries from CommandPalette');

  const labelIndex = buildLabelIndex(catalogue, sidebarEntries, switcherEntries);
  const paletteEntries = resolvePalettePaths(rawPaletteEntries, labelIndex);

  const sidebarByPath = new Map();
  for (const entry of sidebarEntries) sidebarByPath.set(entry.path, entry);
  const switcherByPath = new Map();
  for (const entry of switcherEntries) switcherByPath.set(entry.path, entry);
  const paletteByPath = new Map();
  const paletteDuplicates = [];
  for (const entry of paletteEntries) {
    if (!entry.path) continue;
    if (paletteByPath.has(entry.path)) {
      paletteDuplicates.push({ path: entry.path, label: entry.label });
    } else {
      paletteByPath.set(entry.path, entry);
    }
  }

  const allPaths = [];
  const pushUnique = (p) => {
    if (p && !allPaths.includes(p)) allPaths.push(p);
  };
  for (const e of sidebarEntries) pushUnique(e.path);
  for (const e of switcherEntries) pushUnique(e.path);
  for (const e of paletteEntries) pushUnique(e.path);

  const sidebarTopOrder = sidebarEntries.filter((e) => !e.parent).map((e) => e.path);
  const switcherTopOrder = switcherEntries.filter((e) => !e.parent).map((e) => e.path);
  const paletteOrder = paletteEntries.filter((e) => e.path).map((e) => e.path);

  const orderInversions = {
    sidebarVsSwitcher: findOrderInversions(sidebarTopOrder, switcherTopOrder),
    sidebarVsPalette: findOrderInversions(sidebarTopOrder, paletteOrder),
    switcherVsPalette: findOrderInversions(switcherTopOrder, paletteOrder),
  };

  const invertedPaths = new Set();
  for (const list of Object.values(orderInversions)) {
    for (const pair of list) {
      invertedPaths.add(pair[0]);
      invertedPaths.add(pair[1]);
    }
  }

  const primaryPaths = new Set([...sidebarTopOrder, ...switcherTopOrder]);
  const catalogueByPath = new Map(catalogue.map((p) => [p.path, p.label]));
  const rows = [];

  for (const routePath of allPaths) {
    const sb = sidebarByPath.get(routePath) || null;
    const sw = switcherByPath.get(routePath) || null;
    const pal = paletteByPath.get(routePath) || null;
    const mismatches = [];

    const present = [
      sb && { name: 'sidebar', entry: sb },
      sw && { name: 'switcher', entry: sw },
      pal && { name: 'palette', entry: pal },
    ].filter(Boolean);

    if (primaryPaths.has(routePath)) {
      if (!sb) mismatches.push({ kind: 'missing', detail: 'missing from Sidebar' });
      if (!sw) mismatches.push({ kind: 'missing', detail: 'missing from Breadcrumb Switcher' });
      if (!pal) mismatches.push({ kind: 'missing', detail: 'missing from Command Palette' });
    } else if (!UNLISTED_PATHS.has(routePath) && !routePath.startsWith('/org/')) {
      if (!sb && (sw || pal)) mismatches.push({ kind: 'missing', detail: 'missing from Sidebar' });
      if (!sw && (sb || pal)) mismatches.push({ kind: 'missing', detail: 'missing from Breadcrumb Switcher' });
      if (!pal && (sb || sw)) mismatches.push({ kind: 'missing', detail: 'missing from Command Palette' });
    }

    const labelSet = new Set(present.map((s) => normalizeText(s.entry.label)));
    if (labelSet.size > 1) {
      mismatches.push({
        kind: 'label',
        detail: present.map((s) => `${s.name}: "${s.entry.label}"`).join(', '),
      });
    }

    if (sb && sw) {
      const sbGroup = `${sb.group || ''}/${sb.parent || ''}`;
      const swGroup = `${sw.group || ''}/${sw.parent || ''}`;
      if (sbGroup !== swGroup) {
        mismatches.push({
          kind: 'grouping',
          detail: `sidebar (${sb.parent || sb.group || 'flat'}) vs switcher (${sw.parent || sw.group || 'flat'})`,
        });
      }
    }

    if (pal && (sb || sw)) {
      const ref = sb || sw;
      const refScope = ref.parent || ref.group || null;
      const palScope = pal.group || null;
      if (refScope && palScope && refScope.toLowerCase() !== palScope.toLowerCase()) {
        mismatches.push({
          kind: 'grouping',
          detail: `${sb ? 'sidebar' : 'switcher'} (${refScope}) vs palette (${palScope})`,
        });
      }
    }

    const badges = present.map((s) => s.entry.badge || null);
    if (new Set(badges).size > 1) {
      mismatches.push({
        kind: 'badge',
        detail: present.map((s) => `${s.name}: ${s.entry.badge ?? 'none'}`).join(', '),
      });
    }

    if (invertedPaths.has(routePath)) {
      mismatches.push({
        kind: 'ordering',
        detail: 'relative order differs across surfaces',
      });
    }

    rows.push({
      path: routePath,
      canonicalLabel: catalogueByPath.get(routePath) || (sb && sb.label) || (sw && sw.label) || (pal && pal.label) || routePath,
      sidebar: sb ? { label: sb.label, group: sb.group, parent: sb.parent, order: sb.order, badge: sb.badge } : null,
      switcher: sw ? { label: sw.label, group: sw.group, parent: sw.parent, order: sw.order, badge: sw.badge } : null,
      palette: pal ? { label: pal.label, group: pal.group, order: pal.order, badge: pal.badge, resolvedBy: pal.resolvedBy } : null,
      mismatches,
      ok: mismatches.length === 0,
    });
  }

  const topLevelRoutes = [];
  for (const p of [...sidebarTopOrder, '/settings/extensions', '/settings/status']) {
    if (!topLevelRoutes.includes(p)) topLevelRoutes.push(p);
  }

  const breadcrumbVsH1 = [];
  for (const routePath of topLevelRoutes) {
    await go(routePath);
    const navData = await page.evaluate(() => {
      const isVisible = (el) => {
        if (!el || !el.getClientRects().length) return false;
        const style = getComputedStyle(el);
        return style.visibility !== 'hidden' && style.display !== 'none';
      };
      const nav = document.querySelector('nav[aria-label="breadcrumb"], [data-slot="breadcrumb"]');
      const items = nav
        ? [...nav.querySelectorAll('[data-slot="breadcrumb-item"]')]
            .filter(isVisible)
            .map((el) => ({
              text: (el.innerText || '').replace(/\s+/g, ' ').trim(),
              isOrg: Boolean(el.querySelector('[aria-label^="Organisation:"]')),
            }))
            .filter((item) => item.text)
        : [];
      const h1 = (document.querySelector('h1')?.innerText || '').replace(/\s+/g, ' ').trim();
      return { items, h1 };
    });

    const trail = navData.items.map((i) => i.text);
    const nonOrg = navData.items.filter((i) => !i.isOrg).map((i) => i.text);
    const activeCrumb = nonOrg.length ? nonOrg[nonOrg.length - 1] : '';
    const match = Boolean(activeCrumb && navData.h1 && normalizeKey(activeCrumb) === normalizeKey(navData.h1));
    const detail = !navData.h1
      ? 'missing h1 heading'
      : (!activeCrumb ? 'missing breadcrumb label' : (match ? '' : `breadcrumb "${activeCrumb}" vs h1 "${navData.h1}"`));

    breadcrumbVsH1.push({
      path: routePath,
      breadcrumbTrail: trail,
      activeCrumb,
      h1: navData.h1,
      match,
      detail,
    });

    if (typeof collectPageHealth === 'function') {
      await collectPageHealth(page);
    }
  }

  const unresolvedPalette = paletteEntries.filter((e) => !e.path).map((e) => e.label);
  const mismatchCount =
    rows.reduce((sum, r) => sum + r.mismatches.length, 0) +
    breadcrumbVsH1.filter((b) => !b.match).length +
    unresolvedPalette.length +
    paletteDuplicates.length;

  const iaParity = {
    rows,
    orderInversions,
    breadcrumbVsH1,
    unresolvedPalette,
    paletteDuplicates,
    summary: {
      routes: rows.length,
      routesWithMismatches: rows.filter((r) => !r.ok).length,
      mismatchCount,
      breadcrumbMismatches: breadcrumbVsH1.filter((b) => !b.match).length,
    },
  };

  if (typeof setIaParity === 'function') setIaParity(iaParity);

  for (const row of rows) {
    for (const m of row.mismatches) {
      warn(`${row.path} [${m.kind}]: ${m.detail}`);
    }
  }
  for (const b of breadcrumbVsH1) {
    if (!b.match) warn(`${b.path} [breadcrumb-h1]: ${b.detail}`);
  }
  for (const label of unresolvedPalette) {
    warn(`palette [unresolved]: "${label}" could not be mapped to a route`);
  }
  for (const dup of paletteDuplicates) {
    warn(`palette [duplicate]: "${dup.label}" maps to ${dup.path}`);
  }
}

run.meta = {
  viewport: 'desktop',
  section: 'global',
  page: 'navigation',
  route: '/',
  expectation: 'navigation entries match across sidebar, breadcrumb switcher, command palette, and page headings.',
};

module.exports = run;
