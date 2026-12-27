// Drive the dashboard against a running backend (or built-in --mocked server)
// in Chromium. Each module in checks/ exports async (ctx) => {} and may attach
// `meta = { viewport, section, page, route, expectation }`.
//
//   node e2e/run.cjs [--headed] [--mocked] [--url URL] [--record VERSION] [list | all | check ...]
//
// Screenshots (shots/*-light.png, shots/*-dark.png), report.json, results.json
// and report.html go to e2e/out/<stamp>/. --record also writes e2e/results/VERSION.md.
const { execFileSync } = require('child_process');
const fs = require('fs');
const http = require('http');
const os = require('os');
const path = require('path');
const {
  DESKTOP,
  slug,
  inferViewportName,
  normalizeCheckDescriptor,
  attachTelemetry,
  collectPageHealth,
  captureRoute,
} = require('./lib/audit-helpers.cjs');

class SkipCheck extends Error {}

const MIME_TYPES = {
  '.css': 'text/css; charset=utf-8',
  '.gif': 'image/gif',
  '.html': 'text/html; charset=utf-8',
  '.ico': 'image/x-icon',
  '.jpeg': 'image/jpeg',
  '.jpg': 'image/jpeg',
  '.js': 'text/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
  '.txt': 'text/plain; charset=utf-8',
  '.wasm': 'application/wasm',
  '.webp': 'image/webp',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
};

function parseArgs(argv) {
  const opts = {
    headed: false,
    mocked: process.env.ARCHIE_E2E_MOCKED === '1',
    record: '',
    url: '',
    checks: [],
  };
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === '--headed') {
      opts.headed = true;
    } else if (arg === '--mocked') {
      opts.mocked = true;
    } else if (arg === '--record') {
      const value = argv[++i];
      if (!value || value.startsWith('-')) {
        console.error('Usage: --record VERSION all|check ...');
        process.exit(1);
      }
      opts.record = value;
    } else if (arg === '--url') {
      const value = argv[++i];
      if (!value || value.startsWith('-')) {
        console.error('Usage: --url URL all|check ...');
        process.exit(1);
      }
      opts.url = value;
    } else {
      opts.checks.push(arg);
    }
  }
  return opts;
}

const cli = parseArgs(process.argv.slice(2));
const available = fs
  .readdirSync(path.join(__dirname, 'checks'))
  .filter((f) => f.endsWith('.cjs'))
  .map((f) => f.slice(0, -4))
  .sort();

if (!cli.checks.length || (cli.checks.length === 1 && cli.checks[0] === 'list')) {
  console.log(
    `Available browser checks:\n${available.map((name) => `  ${name}`).join('\n')}\n\n` +
      `Run: node e2e/run.cjs <check ...>\n` +
      `All: node e2e/run.cjs all\n` +
      `Mocked: node e2e/run.cjs --mocked <check ...>\n` +
      `Watch: node e2e/run.cjs --headed <check ...>`
  );
  process.exit(0);
}

const names = cli.checks.length === 1 && cli.checks[0] === 'all' ? available : cli.checks;
const unknown = names.filter((name) => !available.includes(name));
if (unknown.length) {
  console.error(`Unknown checks: ${unknown.join(', ')}. Run node e2e/run.cjs to list available checks.`);
  process.exit(1);
}

const { chromium } = require('playwright');
const startedAtDate = new Date();
const startedAtMs = startedAtDate.getTime();
const stamp = startedAtDate.toISOString().replace(/[:.]/g, '-');
const out = path.join(__dirname, 'out', stamp);
fs.mkdirSync(out, { recursive: true });

function gitValue(cwd, args, fallback = 'unknown') {
  try {
    return execFileSync('git', args, { cwd, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim() || fallback;
  } catch {
    return fallback;
  }
}

function findPlaywrightCachedChrome() {
  const cacheRoots = [
    path.join(os.homedir(), '.cache', 'ms-playwright'),
    process.env.PLAYWRIGHT_BROWSERS_PATH || '',
  ].filter(Boolean);
  for (const root of cacheRoots) {
    if (!fs.existsSync(root)) continue;
    const dirs = fs
      .readdirSync(root)
      .filter((d) => d.startsWith('chromium-'))
      .sort()
      .reverse();
    for (const dir of dirs) {
      const candidates = [
        path.join(root, dir, 'chrome-linux64', 'chrome'),
        path.join(root, dir, 'chrome-linux', 'chrome'),
      ];
      for (const candidate of candidates) {
        if (fs.existsSync(candidate)) return candidate;
      }
    }
  }
  return null;
}

function resolveExecutablePath() {
  if (process.env.CHROME_BIN && fs.existsSync(process.env.CHROME_BIN)) {
    return process.env.CHROME_BIN;
  }
  try {
    const defaultPath = chromium.executablePath();
    if (defaultPath && fs.existsSync(defaultPath)) return undefined;
  } catch {
    // fall through to manual lookup
  }
  const cached = findPlaywrightCachedChrome();
  if (cached) return cached;
  for (const bin of ['google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']) {
    try {
      const found = execFileSync('which', [bin], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
      if (found) return found;
    } catch {
      // keep searching
    }
  }
  return undefined;
}

function mockedApiResponse(pathname, origin) {
  if (pathname === '/api/auth/status') {
    return {
      status: 200,
      body: {
        setup_required: false,
        user: { id: 'u-e2e', display_name: 'Operator', email: 'operator@example.test', kind: 'operator' },
        instance: 'archie',
      },
    };
  }
  if (pathname === '/api/authentication') {
    return {
      status: 200,
      body: {
        public_url: origin,
        oidc_issuer: '',
        oidc_client_id: '',
        oidc_audience: '',
        trusted_proxies: [],
      },
    };
  }
  if (pathname === '/api/capabilities') {
    return { status: 200, body: { sections: { chat: true } } };
  }
  if (pathname === '/api/orgs') {
    return {
      status: 200,
      body: {
        orgs: [{ id: 'org-test', name: 'Test Org', role: 'owner', version: 1 }],
        current: 'org-test',
        instance_admin: true,
      },
    };
  }
  if (pathname === '/api/orgs/org-test') {
    return { status: 200, body: { id: 'org-test', name: 'Test Org', role: 'owner', version: 1 } };
  }
  if (/^\/api\/orgs\/[^/]+\/history$/.test(pathname)) {
    return { status: 200, body: { events: [] } };
  }
  if (/^\/api\/orgs\/[^/]+\/members$/.test(pathname)) {
    return { status: 200, body: { members: [] } };
  }
  if (/^\/api\/orgs\/[^/]+\/users$/.test(pathname)) {
    return { status: 200, body: { users: [] } };
  }
  if (/^\/api\/orgs\/[^/]+\/members\/[^/]+$/.test(pathname)) {
    return {
      status: 200,
      body: {
        display_name: 'Mock Member',
        identity_id: 'mock-member',
        kind: 'user',
        role: 'viewer',
        status: 'active',
        security_admin: false,
        joined_at: '2026-01-01T00:00:00Z',
        workspaces: [],
      },
    };
  }
  if (/^\/api\/orgs\/[^/]+\/users\/[^/]+$/.test(pathname)) {
    return {
      status: 200,
      body: {
        display_name: 'Mock User',
        identity_id: 'mock-user',
        kind: 'user',
        role: 'viewer',
        status: 'active',
        security_admin: false,
        joined_at: '2026-01-01T00:00:00Z',
        workspaces: [],
      },
    };
  }
  if (/^\/api\/orgs\/[^/]+\/member-candidates$/.test(pathname)) {
    return { status: 200, body: { identities: [] } };
  }
  if (/^\/api\/orgs\/[^/]+\/user-candidates$/.test(pathname)) {
    return { status: 200, body: { identities: [] } };
  }
  if (/^\/api\/orgs\/[^/]+\/workspaces$/.test(pathname)) {
    return { status: 200, body: { workspaces: [] } };
  }
  if (pathname === '/api/extensions/catalogue') {
    return { status: 503, body: { detail: 'Catalogue unavailable in mocked mode' } };
  }
  if (pathname === '/api/extensions/catalogue-source') {
    return { status: 200, body: { configured: false } };
  }
  if (pathname === '/api/events' || pathname === '/api/audit/events') {
    return { status: 200, body: { events: [], more: false } };
  }
  if (pathname === '/api/access/decisions') {
    return { status: 200, body: { decisions: [], more: false } };
  }
  if (pathname === '/api/access/vocabulary') {
    return { status: 200, body: { policies: [], roles: [] } };
  }
  if (pathname === '/api/access/policies') {
    return { status: 200, body: { policies: [], version: 1 } };
  }
  if (pathname === '/api/workflows') {
    return { status: 200, body: { workflows: [], more: false } };
  }
  if (pathname === '/api/workflow-drafts') {
    return { status: 200, body: { drafts: [], more: false } };
  }
  if (pathname === '/api/workflow-primitives') {
    return { status: 200, body: { steps: [], primitives: [] } };
  }
  if (pathname === '/api/captures') {
    return { status: 200, body: { captures: [] } };
  }
  if (pathname === '/api/controls/guards') {
    return { status: 200, body: { guards: [] } };
  }
  if (pathname === '/api/memory/notes' || pathname === '/api/memory/shared' || pathname === '/api/memory/proposals') {
    return { status: 200, body: { notes: [] } };
  }
  if (pathname === '/api/chat/sessions') {
    return { status: 200, body: { sessions: [] } };
  }
  if (pathname === '/api/chat/tools') {
    return { status: 200, body: { tools: [] } };
  }
  if (pathname === '/api/account/passkeys') {
    return { status: 200, body: { passkeys: [] } };
  }
  if (pathname === '/api/account/channels') {
    return { status: 200, body: { links: [], connectors: [] } };
  }
  if (pathname === '/api/audit/vocabulary') {
    return { status: 200, body: { categories: [], actions: [], outcomes: [] } };
  }
  if (pathname === '/api/first-run') {
    return { status: 200, body: { steps: [], complete: true } };
  }
  if (pathname === '/api/system/health') {
    return {
      status: 200,
      body: {
        checked_at: new Date().toISOString(),
        checks: [],
        connectors: [],
        healthy: true,
        runner: { healthy: true, workers: 0 },
        version: '1.0.0',
      },
    };
  }
  if (pathname === '/api/system/bootstrap') {
    return {
      status: 200,
      body: {
        admin_token_set: true,
        admin_token_source: 'config',
        sealing_identity_set: true,
      },
    };
  }
  if (pathname === '/health/detailed') {
    return { status: 200, body: { status: 'ok', version: '1.0.0' } };
  }
  if (pathname === '/api/settings/model-policy') {
    return { status: 200, body: { workflow_aliases: null, chat_aliases: null } };
  }
  if (pathname === '/api/settings') {
    return { status: 200, body: { approval_deadline: '', default_owner: '', escalation: [] } };
  }
  if (pathname.startsWith('/api/policies/')) {
    return { status: 200, body: { kind: pathname.split('/').pop() || 'basic', body: '', version: 1 } };
  }
  if (pathname === '/api/update-sets/export') {
    return { status: 200, body: { update_set_yaml: '', digest: '', exported_at: '', schema_version: '' } };
  }
  if (
    pathname === '/api/runs' ||
    pathname === '/api/proposals' ||
    pathname === '/api/alerts' ||
    pathname === '/api/approvals' ||
    pathname === '/api/groups' ||
    pathname === '/api/sources' ||
    pathname === '/api/triggers' ||
    pathname === '/api/schedules' ||
    pathname === '/api/event-types' ||
    pathname === '/api/workflow-stats' ||
    pathname === '/api/extension-kinds' ||
    pathname === '/api/extensions' ||
    pathname === '/api/connectors' ||
    pathname === '/api/guards' ||
    pathname === '/api/secret-engines' ||
    pathname === '/api/packages' ||
    pathname === '/api/credentials' ||
    pathname === '/api/credential-kinds' ||
    pathname === '/api/settings/model-providers' ||
    pathname === '/api/settings/model-classes' ||
    pathname === '/api/action-types' ||
    pathname === '/api/tokens' ||
    pathname === '/api/composer/messages'
  ) {
    return { status: 200, body: [] };
  }
  // Unknown detail ids read as a real server's 404, so detail pages render
  // their not-found states instead of crashing on an empty 200 shape.
  if (/^\/api\/runs\/[^/]+$/.test(pathname)) {
    return { status: 404, body: { detail: 'Run not found in mocked mode' } };
  }
  if (/^\/api\/proposals\/[^/]+$/.test(pathname)) {
    return { status: 404, body: { detail: 'Proposal not found in mocked mode' } };
  }
  if (/^\/api\/workflows\/[^/]+$/.test(pathname)) {
    return { status: 404, body: { detail: 'Workflow not found in mocked mode' } };
  }
  if (/^\/api\/workflows\/[^/]+\/draft$/.test(pathname)) {
    return { status: 404, body: { detail: 'Workflow draft not found in mocked mode' } };
  }
  if (/^\/api\/alerts\/[^/]+$/.test(pathname)) {
    return { status: 404, body: { detail: 'Alert not found in mocked mode' } };
  }
  if (/^\/api\/action-types\/[^/]+$/.test(pathname)) {
    return { status: 404, body: { detail: 'Action type not found in mocked mode' } };
  }
  if (/^\/api\/triggers\/[^/]+\/draft$/.test(pathname)) {
    return { status: 404, body: { detail: 'Trigger draft not found in mocked mode' } };
  }
  if (/^\/api\/schedules\/[^/]+\/draft$/.test(pathname)) {
    return { status: 404, body: { detail: 'Schedule draft not found in mocked mode' } };
  }
  return { status: 200, body: {} };
}

function startMockServer(proxyTarget) {
  const distDir = path.resolve(__dirname, '../dist');
  if (!proxyTarget && !fs.existsSync(path.join(distDir, 'index.html'))) {
    throw new Error('Mocked mode requires a built dashboard. Run pnpm run build first (or pass --url URL).');
  }
  const openSockets = new Set();
  const proxyUrl = proxyTarget ? new URL(proxyTarget) : null;

  const server = http.createServer((req, res) => {
    const host = req.headers.host || '127.0.0.1';
    const reqUrl = new URL(req.url || '/', `http://${host}`);
    const origin = `http://${host}`;

    if (reqUrl.pathname === '/api/stream' || reqUrl.pathname === '/api/composer/stream') {
      res.writeHead(200, {
        'Content-Type': 'text/event-stream; charset=utf-8',
        'Cache-Control': 'no-cache',
        Connection: 'keep-alive',
      });
      res.write(': ready\n\n');
      const keepAlive = setInterval(() => {
        if (!res.writableEnded) res.write(': ping\n\n');
      }, 15000);
      req.on('close', () => {
        clearInterval(keepAlive);
      });
      return;
    }

    if (reqUrl.pathname.startsWith('/api/') || reqUrl.pathname.startsWith('/health/')) {
      const reply = mockedApiResponse(reqUrl.pathname, origin);
      const payload = JSON.stringify(reply.body);
      res.writeHead(reply.status, {
        'Content-Type': reply.status >= 400 ? 'application/problem+json' : 'application/json; charset=utf-8',
        'Content-Length': Buffer.byteLength(payload),
      });
      res.end(payload);
      return;
    }

    if (proxyUrl) {
      const client = proxyUrl.protocol === 'https:' ? require('https') : http;
      const upstream = client.request(
        {
          protocol: proxyUrl.protocol,
          hostname: proxyUrl.hostname,
          port: proxyUrl.port || (proxyUrl.protocol === 'https:' ? 443 : 80),
          path: reqUrl.pathname + reqUrl.search,
          method: req.method,
          headers: { ...req.headers, host: proxyUrl.host },
        },
        (upRes) => {
          res.writeHead(upRes.statusCode || 502, upRes.headers);
          upRes.pipe(res);
        }
      );
      upstream.on('error', (err) => {
        res.writeHead(502, { 'Content-Type': 'text/plain; charset=utf-8' });
        res.end(`Upstream proxy error: ${err.message}`);
      });
      req.pipe(upstream);
      return;
    }

    const safeRel = path.normalize(decodeURIComponent(reqUrl.pathname)).replace(/^(\.\.[/\\])+/, '');
    let filePath = path.join(distDir, safeRel === '/' ? 'index.html' : safeRel);
    if (!filePath.startsWith(distDir) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
      filePath = path.join(distDir, 'index.html');
    }
    const ext = path.extname(filePath).toLowerCase();
    res.writeHead(200, { 'Content-Type': MIME_TYPES[ext] || 'application/octet-stream' });
    fs.createReadStream(filePath).pipe(res);
  });

  server.on('connection', (socket) => {
    openSockets.add(socket);
    socket.on('close', () => openSockets.delete(socket));
  });

  return new Promise((resolve, reject) => {
    server.once('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      resolve({
        url: `http://127.0.0.1:${addr.port}`,
        close: () =>
          new Promise((done) => {
            for (const socket of openSockets) socket.destroy();
            server.close(() => done());
          }),
      });
    });
  });
}

function loadLocalPlugins() {
  const pluginsDir = path.join(__dirname, 'plugins');
  if (!fs.existsSync(pluginsDir)) return [];
  const files = fs
    .readdirSync(pluginsDir)
    .filter((f) => f.endsWith('.local.js'))
    .sort((a, b) => a.localeCompare(b));
  const plugins = [];
  for (const file of files) {
    const fullPath = path.join(pluginsDir, file);
    if (!fs.statSync(fullPath).isFile()) continue;
    const raw = fs.readFileSync(fullPath, 'utf8');
    plugins.push({
      name: file,
      code: raw.replace(/<\/(script)/gi, '<\\/$1'),
    });
  }
  return plugins;
}

function buildPluginTags(plugins) {
  if (!plugins.length) return '';
  return plugins
    .map((p) => `<script data-e2e-plugin="${p.name.replace(/"/g, '&quot;')}">\n${p.code}\n</script>`)
    .join('\n');
}

function serializeForScript(value) {
  return JSON.stringify(value)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

function buildReport(results, meta, iaParity) {
  const passed = results.filter((r) => r.status === 'pass').length;
  const warned = results.filter((r) => r.status === 'warn').length;
  const failed = results.filter((r) => r.status === 'fail').length;
  const skipped = results.filter((r) => r.status === 'skip');
  const verdict = failed > 0 ? 'fail' : warned > 0 ? 'warn' : 'pass';
  const totalScreenshots = results.reduce((n, r) => n + (r.screenshots ? r.screenshots.length : 0), 0);

  const checks = results
    .filter((r) => r.status !== 'skip')
    .map((r) => {
      const images = {};
      for (const s of r.screenshots || []) {
        const key = slug(s.label || s.name || 'shot');
        if (s.light) images[`${key}-light`] = s.light;
        if (s.dark) images[`${key}-dark`] = s.dark;
      }
      const consoleErrors = (r.telemetry && r.telemetry.consoleErrors ? r.telemetry.consoleErrors : []).map(
        (e) => e.formatted || e.text || String(e)
      );
      const pageErrors = (r.telemetry && r.telemetry.pageErrors ? r.telemetry.pageErrors : []).map(
        (e) => e.message || String(e)
      );
      const failedRequests = (r.telemetry && r.telemetry.failedRequests ? r.telemetry.failedRequests : []).map(
        (req) => ({
          status: req.status,
          method: req.method,
          url: req.url,
          errorText: req.errorText || '',
        })
      );
      const diagnostics = [
        ...r.problems,
        ...r.warnings.map((w) => `WARN: ${w}`),
        ...consoleErrors.map((e) => `CONSOLE: ${e}`),
        ...pageErrors.map((e) => `PAGEERROR: ${e}`),
        ...failedRequests.map((req) => (req.status ? `HTTP ${req.status}: ${req.method} ${req.url}` : `NET FAIL (${req.errorText}): ${req.method} ${req.url}`)),
      ];

      return {
        id: r.check,
        label: r.descriptor.label,
        viewport: r.descriptor.viewport,
        section: r.descriptor.section,
        page: r.descriptor.page,
        expectation: r.descriptor.expectation,
        route: r.descriptor.route,
        routes: r.routes,
        mode: meta.mode,
        status: r.status,
        durationMs: r.ms,
        duration_ms: r.ms,
        diff_pct: 0,
        ...(diagnostics.length ? { error: { message: diagnostics.join('\n') } } : {}),
        problems: r.problems,
        warnings: r.warnings,
        assertions: r.assertions,
        healthFindings: r.healthFindings,
        telemetry: r.telemetry,
        console_errors: consoleErrors,
        page_errors: pageErrors,
        failed_requests: failedRequests,
        rerun: `node e2e/run.cjs${meta.mode === 'mocked' ? ' --mocked' : ''} ${r.check}`,
        screenshots: r.screenshots,
        images,
        artifacts: r.artifacts,
      };
    });

  return {
    title: process.env.ARCHIE_E2E_TITLE || 'Archie dashboard browser checks',
    verdict,
    stamp: meta.stamp,
    gitSha: meta.gitSha,
    gitBranch: meta.gitBranch,
    mode: meta.mode,
    baseUrl: meta.baseUrl,
    startedAt: meta.startedAt,
    durationMs: meta.durationMs,
    timestamp: meta.startedAt,
    repos: { frontend: meta.gitSha, core: meta.coreSha },
    target: meta.target,
    summary: {
      total: checks.length,
      passed,
      warned,
      failed,
      skipped: skipped.length,
      screenshots: totalScreenshots,
    },
    skips: skipped.map((r) => `${r.check}: ${r.skipReason}`),
    gates: [
      {
        name: 'Browser E2E',
        cmd: `node e2e/run.cjs${meta.mode === 'mocked' ? ' --mocked' : ''} ${names.length === available.length ? 'all' : names.join(' ')}`,
        status: verdict,
        scope: `${passed} pass, ${warned} warn, ${failed} fail, ${skipped.length} skip`,
        duration_ms: meta.durationMs,
      },
    ],
    changes: {
      surface: [
        { label: 'Target', value: meta.target },
        { label: 'Mode', value: meta.mode },
        { label: 'Frontend', value: `${meta.gitSha} (${meta.gitBranch})` },
        { label: 'Core', value: meta.coreSha },
        { label: 'Checks', value: `${results.length} run` },
      ],
      deltas: [
        { label: 'Screenshots', value: `${totalScreenshots} light/dark pairs captured` },
        { label: 'IA Parity', value: iaParity ? `${iaParity.summary.mismatchCount} mismatch(es) across ${iaParity.summary.routes} routes` : 'Not run' },
      ],
    },
    iaParity: iaParity || null,
    checks,
  };
}

function writeRecord(version, results, baseUrl) {
  const dir = path.join(__dirname, 'results');
  fs.mkdirSync(dir, { recursive: true });
  const rows = results.map((r) => {
    const details = [...r.problems, ...r.warnings.map((w) => `WARN: ${w}`)].join('<br>').replace(/\|/g, '\\|');
    return `| ${r.check} | ${r.status} | ${details} |`;
  });
  const passed = results.filter((r) => r.status === 'pass' || r.status === 'warn').length;
  fs.writeFileSync(
    path.join(dir, `${version}.md`),
    [
      `# ${version}`,
      '',
      `Run ${new Date().toISOString()} against ${baseUrl}: ${passed} of ${results.length} checks passed.`,
      '',
      '| Check | Result | Problems |',
      '| --- | --- | --- |',
      ...rows,
      '',
    ].join('\n')
  );
}

(async () => {
  const explicitUrl = cli.url || process.env.ARCHIE_E2E_URL || '';
  const mode = cli.mocked ? 'mocked' : 'live';
  let mockServer = null;
  let base = explicitUrl || 'http://localhost:5173';
  let browser = null;
  let iaParity = null;

  try {
    if (cli.mocked) {
      mockServer = await startMockServer(explicitUrl);
      base = mockServer.url;
    }

    const executablePath = resolveExecutablePath();
    browser = await chromium.launch({
      ...(executablePath ? { executablePath } : {}),
      headless: !cli.headed,
      slowMo: cli.headed ? 150 : 0,
    });

    const context = await browser.newContext({ viewport: DESKTOP });
    if (!cli.mocked) {
      const sessionToken = process.env.ARCHIE_E2E_SESSION_TOKEN || '';
      if (sessionToken) {
        await context.addCookies([{ name: 'archie_session', value: sessionToken, url: base }]);
      } else {
        const login = await context.request.post(base + '/api/auth/login', {
          headers: { 'X-Archie-CSRF': '1', Origin: base },
          data: {
            email: process.env.ARCHIE_E2E_EMAIL || 'operator@example.test',
            password: process.env.ARCHIE_E2E_PASSWORD || 'archie-local-e2e-password',
          },
        });
        if (!login.ok()) {
          throw new Error(`Test account sign-in failed (${login.status()}): ${await login.text()}`);
        }
      }
    }
    const storageState = await context.storageState();
    await context.close();

    const results = [];
    for (const name of names) {
      console.log(`run  ${name}`);
      const check = require(path.join(__dirname, 'checks', name + '.cjs'));
      const page = await browser.newPage({ viewport: DESKTOP, storageState });
      const telemetry = attachTelemetry(page);
      const problems = [];
      const warnings = [];
      const assertions = [];
      const visitedRoutes = [];
      const healthFindings = [];
      const seenHealthKeys = new Set();
      const screenshots = [];
      const artifacts = [];
      const checkMeta = { ...(check && check.meta ? check.meta : {}) };

      const recordHealth = async () => {
        const vp = page.viewportSize() || DESKTOP;
        let currentPath = '/';
        try {
          currentPath = new URL(page.url()).pathname;
        } catch {
          return null;
        }
        const key = `${currentPath}@${vp.width}x${vp.height}`;
        const health = await collectPageHealth(page).catch(() => null);
        if (!health) return null;
        if (!seenHealthKeys.has(key)) {
          seenHealthKeys.add(key);
          healthFindings.push(health);
          if (!health.ok) {
            for (const issue of health.issues) {
              if (issue.startsWith('UI leak') || issue.startsWith('broken image')) {
                warnings.push(`${currentPath}: ${issue}`);
              }
            }
          }
        }
        return health;
      };

      const go = async (p) => {
        if (p && !visitedRoutes.includes(p)) visitedRoutes.push(p);
        await page.goto(base + p, { waitUntil: 'load' });
        await page.waitForTimeout(1200);
        await recordHealth();
      };

      const settled = async (sel, timeout = 10000) => {
        if (sel) {
          if (/^https?:/.test(sel)) await page.waitForURL(sel, { timeout });
          else if (sel.startsWith('/')) await page.waitForURL('**' + sel, { timeout });
          else await page.locator(sel).first().waitFor({ timeout });
        }
        await page.waitForTimeout(150);
      };

      const shot = async (label, opts = {}) => {
        await page.waitForTimeout(150);
        const captured = await captureRoute(page, `${name}-${slug(label)}`, out, {
          ...opts,
          label: label || 'view',
        });
        screenshots.push(captured);
        if (captured.light) artifacts.push({ file: captured.light, theme: 'light', label: captured.label });
        if (captured.dark) artifacts.push({ file: captured.dark, theme: 'dark', label: captured.label });
        return captured.light || captured.dark;
      };

      const attach = (fileName, data) => {
        const file = `${name}-${fileName}`;
        fs.writeFileSync(path.join(out, file), data);
        artifacts.push({ file });
      };

      const fail = (msg) => problems.push(String(msg));
      const warn = (msg) => warnings.push(String(msg));
      const recordAssertion = (label, ok, detail = '') => {
        assertions.push({ label: String(label), ok: Boolean(ok), ...(detail ? { detail: String(detail) } : {}) });
        if (!ok) fail(detail ? `${label}: ${detail}` : `${label} failed`);
      };
      const tolerate = (re) => telemetry.tolerate(re);
      const ignoreRequest = (re) => telemetry.ignoreRequest(re);
      const skip = (reason) => {
        throw new SkipCheck(reason || 'precondition missing');
      };
      const setMeta = (overrides) => {
        if (overrides && typeof overrides === 'object') Object.assign(checkMeta, overrides);
      };
      const setIaParity = (matrix) => {
        iaParity = matrix;
      };

      const started = Date.now();
      let error = '';
      let skipped = '';
      let finalViewport = DESKTOP;
      try {
        await check({
          page,
          go,
          shot,
          captureRoute: async (label, opts = {}) => {
            const captured = await captureRoute(page, `${name}-${slug(label)}`, out, {
              ...opts,
              label: label || 'view',
            });
            screenshots.push(captured);
            if (captured.light) artifacts.push({ file: captured.light, theme: 'light', label: captured.label });
            if (captured.dark) artifacts.push({ file: captured.dark, theme: 'dark', label: captured.label });
            return captured;
          },
          collectPageHealth: recordHealth,
          fail,
          warn,
          assert: recordAssertion,
          skip,
          settled,
          attach,
          tolerate,
          ignoreRequest,
          withExpectedFailure: telemetry.withExpectedFailure,
          meta: setMeta,
          setIaParity,
          mode,
          baseUrl: base,
        });
        finalViewport = page.viewportSize() || DESKTOP;
      } catch (e) {
        if (e instanceof SkipCheck) skipped = e.message;
        else error = String((e && e.message) || e);
      }

      const snap = telemetry.snapshot();
      if (!skipped && (error || problems.length || snap.consoleErrors.length || snap.pageErrors.length || snap.failedRequests.length)) {
        await shot('failure').catch(() => {});
      }
      telemetry.detach();
      await page.close();

      const allProblems = skipped
        ? []
        : [
            error,
            ...problems,
            ...snap.consoleErrors.map((e) => e.formatted),
            ...snap.pageErrors.map((e) => e.message),
            ...snap.failedRequests.map((r) => (r.status ? `HTTP ${r.status}: ${r.method} ${r.url}` : `NET FAIL (${r.errorText}): ${r.method} ${r.url}`)),
          ].filter(Boolean);

      const status = skipped ? 'skip' : allProblems.length ? 'fail' : warnings.length ? 'warn' : 'pass';
      const primaryRoute = checkMeta.route || visitedRoutes[0] || '/';
      const descriptor = normalizeCheckDescriptor(checkMeta, {
        checkId: name,
        route: primaryRoute,
        viewport: checkMeta.viewport || inferViewportName(finalViewport),
      });

      const result = {
        check: name,
        ok: status !== 'fail',
        status,
        ms: Date.now() - started,
        descriptor,
        routes: visitedRoutes,
        problems: allProblems,
        warnings: skipped ? [] : warnings,
        assertions,
        healthFindings,
        telemetry: snap,
        screenshots,
        artifacts,
      };
      if (skipped) {
        result.skipped = true;
        result.skipReason = skipped;
      }
      results.push(result);

      const tag = status === 'skip' ? 'SKIP' : status === 'fail' ? 'FAIL' : status === 'warn' ? 'WARN' : 'ok  ';
      const extra = skipped
        ? ` (${skipped})`
        : allProblems.length
          ? '\n  ' + allProblems.join('\n  ')
          : warnings.length
            ? ` (${warnings.length} warning${warnings.length === 1 ? '' : 's'})`
            : '';
      console.log(`${tag} ${name}${extra}`);
    }

    const durationMs = Date.now() - startedAtMs;
    const frontendDir = path.join(__dirname, '..');
    const coreDir = path.resolve(__dirname, '../../archie-core');
    const api = process.env.ARCHIE_E2E_API || process.env.ARCHIE_DEV_API || '';

    const report = buildReport(
      results,
      {
        stamp,
        gitSha: gitValue(frontendDir, ['rev-parse', '--short', 'HEAD']),
        gitBranch: gitValue(frontendDir, ['rev-parse', '--abbrev-ref', 'HEAD']),
        coreSha: gitValue(coreDir, ['rev-parse', '--short', 'HEAD']),
        mode,
        baseUrl: base,
        startedAt: startedAtDate.toISOString(),
        durationMs,
        target: base + (api && !cli.mocked ? ` -> ${api}` : ''),
      },
      iaParity
    );

    const reportJsonPath = path.join(out, 'report.json');
    fs.writeFileSync(reportJsonPath, JSON.stringify(report, null, 2));
    fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(results, null, 2));

    const plugins = loadLocalPlugins();
    const pluginTags = buildPluginTags(plugins);
    const tpl = fs.readFileSync(path.join(__dirname, 'report-template.html'), 'utf8');
    let html = tpl.replace('window.__REPORT__ = /*__REPORT_JSON__*/;', () => `window.__REPORT__ = ${serializeForScript(report)};`);
    if (html.includes('<!--__E2E_PLUGINS__-->')) {
      html = html.replace('<!--__E2E_PLUGINS__-->', () => pluginTags);
    } else if (pluginTags) {
      html = html.replace(/<\/body>/i, () => `${pluginTags}\n</body>`);
    }
    const reportHtmlPath = path.join(out, 'report.html');
    fs.writeFileSync(reportHtmlPath, html);

    if (cli.record) writeRecord(cli.record, results, base);
    console.log(`evidence: ${out}`);
    console.log(`report: ${reportHtmlPath}`);
    if (plugins.length) console.log(`plugins: ${plugins.map((p) => p.name).join(', ')}`);
    process.exitCode = results.every((r) => r.status !== 'fail') ? 0 : 1;
  } finally {
    if (browser) await browser.close().catch(() => {});
    if (mockServer) await mockServer.close().catch(() => {});
  }
})().catch((e) => {
  console.error(e);
  process.exit(2);
});
