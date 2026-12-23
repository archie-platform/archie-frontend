const fs = require('fs');
const path = require('path');

const DESKTOP = { width: 1440, height: 900 };
const UUID_PATTERN = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;

const FALLBACK_DESCRIPTORS = {
  accessibility: {
    viewport: 'desktop',
    section: 'global',
    page: 'controls',
    route: '/runs',
    expectation: 'controls are named, table headers are scoped, and dialogs name themselves and close on Escape.',
  },
  audit: {
    viewport: 'desktop',
    section: 'admin',
    page: 'audit',
    route: '/org/audit',
    expectation: 'audit log lists recorded events with their category.',
  },
  'chat-dock': {
    viewport: 'desktop',
    section: 'global',
    page: 'chat-dock',
    route: '/',
    expectation: 'chat dock opens in a pinned split beside content, toggles cleanly, and fits phone width.',
  },
  'decisions-width': {
    viewport: 'desktop',
    section: 'admin',
    page: 'decisions',
    route: '/org/decisions',
    expectation: 'access decisions table fits desktop width without horizontal scrolling.',
  },
  'events-inspector': {
    viewport: 'desktop',
    section: 'automation',
    page: 'inspector',
    route: '/events/inspector',
    expectation: 'captured deliveries keep their source label and show the event payload.',
  },
  extensions: {
    viewport: 'desktop',
    section: 'admin',
    page: 'extensions',
    route: '/settings/extensions',
    expectation: 'extensions catalogue filters, installs, displays status, and removes cleanly.',
  },
  'ia-parity': {
    viewport: 'desktop',
    section: 'global',
    page: 'navigation',
    route: '/',
    expectation: 'navigation entries match across sidebar, breadcrumb switcher, command palette, and page headings.',
  },
  'phone-overflow': {
    viewport: 'mobile',
    section: 'global',
    page: 'routes',
    route: '/',
    expectation: 'static routes fit phone width with no horizontal overflow or clipped controls.',
  },
  'proposal-change': {
    viewport: 'desktop',
    section: 'operations',
    page: 'proposals',
    route: '/proposals',
    expectation: 'proposal change section renders workflow source rather than escaped JSON.',
  },
  routes: {
    viewport: 'desktop',
    section: 'global',
    page: 'routes',
    route: '/',
    expectation: 'static routes load with a heading, fit desktop width, and avoid stray whitespace.',
  },
  seeded: {
    viewport: 'desktop',
    section: 'automation',
    page: 'events',
    route: '/events/sources',
    expectation: 'seeded source, trigger, capture, and run appear in their views.',
  },
  'workflow-editor': {
    viewport: 'desktop',
    section: 'automation',
    page: 'workflows',
    route: '/workflows',
    expectation: 'workflow editor renders the script and opens an accessible run dialog.',
  },
};

function slug(label) {
  return String(label || '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'home';
}

function inferViewportName(viewportOrWidth) {
  if (typeof viewportOrWidth === 'string' && viewportOrWidth.trim()) {
    return viewportOrWidth.trim().toLowerCase();
  }
  const width = typeof viewportOrWidth === 'number'
    ? viewportOrWidth
    : (viewportOrWidth && typeof viewportOrWidth.width === 'number' ? viewportOrWidth.width : DESKTOP.width);
  if (width <= 500) return 'mobile';
  if (width <= 1366) return 'laptop';
  return 'desktop';
}

function inferSectionFromRoute(route) {
  const clean = String(route || '').split('?')[0].split('#')[0];
  if (!clean) return 'global';
  if (clean === '/' || /^\/(runs|alerts|proposals)(\/|$)/.test(clean)) return 'operations';
  if (/^\/(workflows|events)(\/|$)/.test(clean)) return 'automation';
  if (/^\/controls(\/|$)/.test(clean)) return 'governance';
  if (/^\/(org|settings)(\/|$)/.test(clean)) return 'admin';
  return 'global';
}

function inferPageFromRoute(route, checkId) {
  const clean = String(route || '').split('?')[0].split('#')[0];
  if (clean === '/') return 'dashboard';
  const segments = clean
    .split('/')
    .filter(Boolean)
    .filter((seg) => !seg.startsWith(':') && !UUID_PATTERN.test(seg));
  if (segments.length) return slug(segments[segments.length - 1]);
  return slug(checkId || 'page');
}

function deriveFallbackDescriptor({ checkId = 'check', route = '', viewport = null, expectation = '' } = {}) {
  const preset = FALLBACK_DESCRIPTORS[checkId] || {};
  const resolvedRoute = route || preset.route || '';
  const resolvedViewport = viewport ? inferViewportName(viewport) : (preset.viewport || 'desktop');
  const resolvedSection = preset.section || inferSectionFromRoute(resolvedRoute);
  const resolvedPage = preset.page || inferPageFromRoute(resolvedRoute, checkId);
  const resolvedExpectation = expectation || preset.expectation || `${checkId} passes without console, page, or network errors.`;
  return {
    viewport: resolvedViewport,
    section: resolvedSection,
    page: resolvedPage,
    route: resolvedRoute,
    expectation: resolvedExpectation,
  };
}

function formatCheckLabel(descriptor = {}) {
  const viewport = descriptor.viewport || 'desktop';
  const section = descriptor.section || 'global';
  const page = descriptor.page || 'page';
  const expectation = String(descriptor.expectation || 'renders cleanly without errors.').trim();
  return `(${viewport}|${section}|${page}): ${expectation}`;
}

function normalizeCheckDescriptor(raw = {}, fallbackCtx = {}) {
  const fallback = deriveFallbackDescriptor(fallbackCtx);
  const merged = {
    viewport: raw.viewport ? inferViewportName(raw.viewport) : fallback.viewport,
    section: raw.section ? String(raw.section).trim().toLowerCase() : fallback.section,
    page: raw.page ? String(raw.page).trim().toLowerCase() : fallback.page,
    route: raw.route || fallback.route || '/',
    expectation: raw.expectation ? String(raw.expectation).trim() : fallback.expectation,
  };
  return {
    ...merged,
    label: formatCheckLabel(merged),
  };
}

function matchesPattern(pattern, candidate) {
  if (typeof pattern === 'function') return Boolean(pattern(candidate));
  if (pattern instanceof RegExp) return pattern.test(candidate);
  if (typeof pattern === 'string') return candidate.includes(pattern);
  return false;
}

function attachTelemetry(page, opts = {}) {
  const consoleErrors = [];
  const pageErrors = [];
  const failedRequests = [];
  const toleratedPatterns = [...(opts.tolerate || [])];
  const ignoredRequestPatterns = [...(opts.ignoreRequests || [])];

  const isConsoleExcluded = (entry) => {
    const candidates = [entry.formatted, entry.text, entry.url].filter(Boolean);
    return toleratedPatterns.some((pat) => candidates.some((c) => matchesPattern(pat, c)));
  };

  const isPageErrorExcluded = (entry) => {
    const candidates = [entry.message, entry.stack].filter(Boolean);
    return toleratedPatterns.some((pat) => candidates.some((c) => matchesPattern(pat, c)));
  };

  const isRequestExcluded = (entry) => {
    const summary = `${entry.status} ${entry.method} ${entry.url} ${entry.errorText || ''}`.trim();
    const candidates = [summary, entry.url, entry.errorText].filter(Boolean);
    const matchesIgnored = ignoredRequestPatterns.some((pat) => candidates.some((c) => matchesPattern(pat, c)));
    const matchesTolerated = toleratedPatterns.some((pat) => candidates.some((c) => matchesPattern(pat, c)));
    return matchesIgnored || matchesTolerated;
  };

  const isExpectedSseAbort = (req, errorText) => {
    if (!/ERR_ABORTED/i.test(errorText || '')) return false;
    if (req.resourceType() === 'eventsource') return true;
    try {
      const pathname = new URL(req.url()).pathname;
      return pathname === '/api/stream' || pathname === '/api/composer/stream' || pathname.endsWith('/events');
    } catch {
      return false;
    }
  };

  const onConsole = (msg) => {
    if (msg.type() !== 'error') return;
    const loc = msg.location ? msg.location() : {};
    const url = loc.url || '';
    const text = msg.text();
    consoleErrors.push({
      text,
      url,
      lineNumber: loc.lineNumber ?? null,
      columnNumber: loc.columnNumber ?? null,
      formatted: url ? `${text} (${url})` : text,
    });
  };

  const onPageError = (err) => {
    pageErrors.push({
      message: String(err && err.message ? err.message : err),
      stack: err && err.stack ? String(err.stack) : '',
    });
  };

  const onResponse = (res) => {
    const status = res.status();
    if (status < 400) return;
    const req = res.request();
    failedRequests.push({
      status,
      method: req.method(),
      url: res.url(),
      resourceType: req.resourceType(),
      errorText: res.statusText() || `HTTP ${status}`,
    });
  };

  const onRequestFailed = (req) => {
    const failure = req.failure();
    const errorText = (failure && failure.errorText) || 'requestfailed';
    if (isExpectedSseAbort(req, errorText)) return;
    failedRequests.push({
      status: 0,
      method: req.method(),
      url: req.url(),
      resourceType: req.resourceType(),
      errorText,
    });
  };

  page.on('console', onConsole);
  page.on('pageerror', onPageError);
  page.on('response', onResponse);
  page.on('requestfailed', onRequestFailed);

  const tolerate = (pattern) => {
    toleratedPatterns.push(pattern);
  };

  const ignoreRequest = (pattern) => {
    ignoredRequestPatterns.push(pattern);
  };

  const withExpectedFailure = async (pattern, fn) => {
    toleratedPatterns.push(pattern);
    ignoredRequestPatterns.push(pattern);
    try {
      return await fn();
    } finally {
      const ti = toleratedPatterns.lastIndexOf(pattern);
      if (ti >= 0) toleratedPatterns.splice(ti, 1);
      const ri = ignoredRequestPatterns.lastIndexOf(pattern);
      if (ri >= 0) ignoredRequestPatterns.splice(ri, 1);
    }
  };

  const snapshot = () => {
    const activeConsole = consoleErrors.filter((e) => !isConsoleExcluded(e));
    const activePage = pageErrors.filter((e) => !isPageErrorExcluded(e));
    const activeRequests = failedRequests.filter((r) => !isRequestExcluded(r));
    const totalRaw = consoleErrors.length + pageErrors.length + failedRequests.length;
    const totalActive = activeConsole.length + activePage.length + activeRequests.length;
    return {
      consoleErrors: activeConsole,
      pageErrors: activePage,
      failedRequests: activeRequests,
      toleratedCount: Math.max(0, totalRaw - totalActive),
    };
  };

  const reset = () => {
    consoleErrors.length = 0;
    pageErrors.length = 0;
    failedRequests.length = 0;
  };

  const detach = () => {
    page.off('console', onConsole);
    page.off('pageerror', onPageError);
    page.off('response', onResponse);
    page.off('requestfailed', onRequestFailed);
  };

  return { tolerate, ignoreRequest, withExpectedFailure, snapshot, reset, detach };
}

async function collectPageHealth(page) {
  const result = await page.evaluate(() => {
    const uuidRe = /\b[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}\b/i;
    const isVisible = (el) => {
      if (!el || !el.getClientRects().length) return false;
      const style = getComputedStyle(el);
      return style.visibility !== 'hidden' && style.display !== 'none';
    };

    const innerWidth = window.innerWidth;
    const scrollWidth = document.documentElement.scrollWidth;
    const overflow = {
      detected: scrollWidth > innerWidth + 1,
      scrollWidth,
      innerWidth,
    };

    const brokenImages = [...document.querySelectorAll('img')]
      .filter((img) => isVisible(img) && img.complete && img.naturalWidth === 0)
      .map((img) => ({
        src: img.getAttribute('src') || img.currentSrc || '',
        alt: img.getAttribute('alt') || '',
      }));

    const devel = [];
    const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
    let node;
    while ((node = walker.nextNode())) {
      const value = node.nodeValue || '';
      if (!value.includes('(devel)')) continue;
      const parent = node.parentElement;
      if (!parent || !isVisible(parent)) continue;
      if (parent.closest('pre, code, textarea, script, style, .xterm')) continue;
      const snippet = value.trim().slice(0, 80);
      if (snippet && !devel.includes(snippet)) devel.push(snippet);
    }

    const doubleBreadcrumbSeparator = [];
    const rawUuidInBreadcrumb = [];
    const breadcrumbs = [...document.querySelectorAll('nav[aria-label="breadcrumb"], [data-slot="breadcrumb"]')].filter(isVisible);
    for (const nav of breadcrumbs) {
      const navText = (nav.innerText || '').replace(/\s+/g, ' ').trim();
      if (/>\s*>/.test(navText)) {
        doubleBreadcrumbSeparator.push(navText.slice(0, 120));
      }
      const list = nav.querySelector('[data-slot="breadcrumb-list"], ol') || nav;
      const children = [...list.children].filter(isVisible);
      let prevWasSep = false;
      for (const child of children) {
        const isSep = child.matches('[data-slot="breadcrumb-separator"]');
        const isItem = child.matches('[data-slot="breadcrumb-item"]');
        if (isSep) {
          if (prevWasSep) {
            doubleBreadcrumbSeparator.push('consecutive breadcrumb separators');
          }
          prevWasSep = true;
        } else if (isItem) {
          const itemText = (child.innerText || '').trim();
          if (itemText) prevWasSep = false;
        }
      }

      const items = [...nav.querySelectorAll('[data-slot="breadcrumb-item"]')].filter(isVisible);
      for (const item of items) {
        const itemText = (item.innerText || '').replace(/\s+/g, ' ').trim();
        const match = itemText.match(uuidRe);
        if (match && !rawUuidInBreadcrumb.includes(match[0])) {
          rawUuidInBreadcrumb.push(match[0]);
        }
      }
    }

    return {
      route: window.location.pathname,
      overflow,
      brokenImages,
      leaks: {
        devel,
        doubleBreadcrumbSeparator: [...new Set(doubleBreadcrumbSeparator)],
        rawUuidInBreadcrumb,
      },
    };
  });

  const issues = [];
  if (result.overflow.detected) {
    issues.push(`horizontal overflow (${result.overflow.scrollWidth}px > ${result.overflow.innerWidth}px)`);
  }
  for (const img of result.brokenImages) {
    issues.push(`broken image: ${img.src || img.alt || '(empty src)'}`);
  }
  for (const snippet of result.leaks.devel) {
    issues.push(`UI leak "(devel)": ${snippet}`);
  }
  for (const hit of result.leaks.doubleBreadcrumbSeparator) {
    issues.push(`UI leak duplicate breadcrumb separator: ${hit}`);
  }
  for (const uuid of result.leaks.rawUuidInBreadcrumb) {
    issues.push(`UI leak raw UUID in breadcrumb: ${uuid}`);
  }

  return {
    ok: issues.length === 0,
    ...result,
    issues,
  };
}

async function captureRoute(page, name, outDir, opts = {}) {
  const shotsDir = path.join(outDir, 'shots');
  fs.mkdirSync(shotsDir, { recursive: true });
  const themes = Array.isArray(opts.themes) && opts.themes.length ? opts.themes : ['light', 'dark'];
  const settleMs = typeof opts.settleMs === 'number' ? opts.settleMs : 120;
  const fullPage = Boolean(opts.fullPage);
  const vp = page.viewportSize() || DESKTOP;
  const vpSuffix = (vp.width === DESKTOP.width && vp.height === DESKTOP.height) ? '' : `-${vp.width}x${vp.height}`;
  const baseStem = `${slug(name)}${vpSuffix}`;

  let stem = baseStem;
  if (!opts.overwrite) {
    for (let n = 2; themes.some((t) => fs.existsSync(path.join(shotsDir, `${stem}-${t}.png`))); n++) {
      stem = `${baseStem}-${n}`;
    }
  }

  const prev = await page.evaluate(() => {
    let stored = null;
    try {
      stored = localStorage.getItem('archie.theme');
    } catch {
      stored = null;
    }
    return {
      datasetTheme: document.documentElement.dataset.theme ?? null,
      storedTheme: stored,
    };
  });

  const files = {};
  try {
    for (const theme of themes) {
      await page.emulateMedia({ colorScheme: theme });
      await page.evaluate((t) => {
        document.documentElement.dataset.theme = t;
        try {
          localStorage.setItem('archie.theme', t);
        } catch {
          // ignore storage errors in restricted contexts
        }
      }, theme);
      await page.evaluate(() => new Promise((resolve) => {
        requestAnimationFrame(() => requestAnimationFrame(resolve));
      }));
      if (settleMs > 0) await page.waitForTimeout(settleMs);
      const fileName = `${stem}-${theme}.png`;
      await page.screenshot({ path: path.join(shotsDir, fileName), fullPage });
      files[theme] = `shots/${fileName}`;
    }
  } finally {
    await page.emulateMedia({ colorScheme: 'no-preference' }).catch(() => {});
    await page.evaluate((state) => {
      if (state.datasetTheme === null) delete document.documentElement.dataset.theme;
      else document.documentElement.dataset.theme = state.datasetTheme;
      try {
        if (state.storedTheme === null) localStorage.removeItem('archie.theme');
        else localStorage.setItem('archie.theme', state.storedTheme);
      } catch {
        // ignore storage errors
      }
    }, prev).catch(() => {});
  }

  return {
    label: opts.label || name,
    name: stem,
    light: files.light || null,
    dark: files.dark || null,
    files,
    viewport: vp,
  };
}

module.exports = {
  DESKTOP,
  FALLBACK_DESCRIPTORS,
  slug,
  inferViewportName,
  inferSectionFromRoute,
  inferPageFromRoute,
  deriveFallbackDescriptor,
  formatCheckLabel,
  normalizeCheckDescriptor,
  attachTelemetry,
  collectPageHealth,
  captureRoute,
};
