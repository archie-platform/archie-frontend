// Drive the dashboard against a running backend in Chromium. Each module in checks/ exports async ({ page, go, shot, fail, skip, settled }).
// A check fails on a thrown error or any console or page error. skip(reason)
// records a skip for a missing precondition and never fails.
//
//   node e2e/run.cjs [--headed] [--record VERSION] [list | all | check ...]
//
// Screenshots, results.json (the manifest) and report.html (the run report) go to
// e2e/out/<stamp>/. --record also writes e2e/results/VERSION.md, the committed
// evidence for a release.
const fs = require('fs');
const path = require('path');

const DESKTOP = { width: 1440, height: 900 };

// Stable label naming: kebab-case, so a route like /org/members becomes
// org-members and / becomes home.
function slug(label) {
  return String(label).toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || 'home';
}

class SkipCheck extends Error {}

const base = process.env.ARCHIE_E2E_URL || 'http://localhost:5173';
const args = process.argv.slice(2);
const headed = args.includes('--headed');
if (headed) args.splice(args.indexOf('--headed'), 1);
let record = '';
if (args[0] === '--record') {
  record = args[1];
  if (!record || record.startsWith('-')) {
    console.error('Usage: --record VERSION all|check ...');
    process.exit(1);
  }
  args.splice(0, 2);
}
const available = fs.readdirSync(path.join(__dirname, 'checks')).filter((f) => f.endsWith('.cjs')).map((f) => f.slice(0, -4)).sort();
if (!args.length || (args.length === 1 && args[0] === 'list')) {
  console.log(`Available browser checks:\n${available.map(name => `  ${name}`).join('\n')}\n\nRun: node e2e/run.cjs <check ...>\nAll: node e2e/run.cjs all\nWatch: node e2e/run.cjs --headed <check ...>`);
  process.exit(0);
}
const names = args.length === 1 && args[0] === 'all' ? available : args;
const unknown = names.filter(name => !available.includes(name));
if (unknown.length) {
  console.error(`Unknown checks: ${unknown.join(', ')}. Run node e2e/run.cjs to list available checks.`);
  process.exit(1);
}
const { chromium } = require('playwright');
const stamp = new Date().toISOString().replace(/[:.]/g, '-');
const out = path.join(__dirname, 'out', stamp);
fs.mkdirSync(out, { recursive: true });

(async () => {
  const browser = await chromium.launch({ headless: !headed, slowMo: headed ? 150 : 0 });
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  // A stack whose account password is not to hand takes a session token the
  // caller already holds (staging runs): no password sign-in, same cookie.
  const sessionToken = process.env.ARCHIE_E2E_SESSION_TOKEN || '';
  if (sessionToken) {
    await context.addCookies([{ name: 'archie_session', value: sessionToken, url: base }]);
  } else {
    const login = await context.request.post(base + '/api/auth/login', {
      headers: { 'X-Archie-CSRF': '1', Origin: base },
      data: { email: process.env.ARCHIE_E2E_EMAIL || 'operator@example.test', password: process.env.ARCHIE_E2E_PASSWORD || 'archie-local-e2e-password' },
    });
    if (!login.ok()) {
      const error = `Test account sign-in failed (${login.status()}): ${await login.text()}`;
      await browser.close();
      throw new Error(error);
    }
  }
  const storageState = await context.storageState();
  await context.close();
  const results = [];
  for (const name of names) {
    console.log(`run  ${name}`);
    const check = require(path.join(__dirname, 'checks', name + '.cjs'));
    // A fresh page per check: open event streams pile up across navigations.
    const page = await browser.newPage({ viewport: { width: 1440, height: 900 }, storageState });
    const errors = [];
    const notes = [];
    page.on('pageerror', (e) => errors.push(String(e)));
    page.on('console', (m) => {
      if (m.type() !== 'error') return;
      const url = m.location().url;
      errors.push(url ? `${m.text()} (${url})` : m.text());
    });
    // Wait for load, never networkidle: the event stream never goes idle.
    const go = async (p) => { await page.goto(base + p, { waitUntil: 'load' }); await page.waitForTimeout(1200); };
    // Harness-owned wait: wait for a selector or URL, then settle briefly.
    const settled = async (sel, timeout = 10000) => {
      if (sel) {
        if (/^https?:/.test(sel)) await page.waitForURL(sel, { timeout });
        else if (sel.startsWith('/')) await page.waitForURL('**' + sel, { timeout });
        else await page.locator(sel).first().waitFor({ timeout });
      }
      await page.waitForTimeout(150);
    };
    const artifacts = [];
    // <check>-<kebab>[-<w>x<h>].png; the viewport suffix marks non-desktop
    // shots. A short settle precedes every capture so checks need no capture
    // wrapper of their own. Every capture is kept: a repeated label gets -2, -3...
    const shot = async (label) => {
      await page.waitForTimeout(150);
      const vp = page.viewportSize() || DESKTOP;
      const suffix = (vp.width === DESKTOP.width && vp.height === DESKTOP.height) ? '' : `-${vp.width}x${vp.height}`;
      const stem = `${name}-${slug(label)}${suffix}`;
      let file = `${stem}.png`;
      for (let n = 2; fs.existsSync(path.join(out, file)); n++) file = `${stem}-${n}.png`;
      await page.screenshot({ path: path.join(out, file) });
      artifacts.push({ file });
      return file;
    };
    // Keep a non-image artifact for this case: written as <check>-<name>.
    const attach = (fileName, data) => {
      const file = `${name}-${fileName}`;
      fs.writeFileSync(path.join(out, file), data);
      artifacts.push({ file });
    };
    const fail = (msg) => notes.push(msg);
    // Drop console errors matching re: a response the page is designed to survive.
    const tolerated = [];
    const tolerate = (re) => tolerated.push(re);
    const skip = (reason) => { throw new SkipCheck(reason || 'precondition missing'); };
    const started = Date.now();
    let error = '';
    let skipped = '';
    try { await check({ page, go, shot, fail, skip, settled, attach, tolerate }); } catch (e) {
      if (e instanceof SkipCheck) skipped = e.message;
      else error = String(e && e.message || e);
    }
    if (error || notes.length) await shot('failure').catch(() => {});
    await page.close();
    const problems = skipped ? [] : [error, ...notes, ...errors.filter((e) => !tolerated.some((re) => re.test(e)))].filter(Boolean);
    const result = { check: name, ok: problems.length === 0, ms: Date.now() - started, problems, artifacts };
    if (skipped) { result.skipped = true; result.skipReason = skipped; }
    results.push(result);
    console.log(`${skipped ? 'SKIP' : problems.length ? 'FAIL' : 'ok  '} ${name}${skipped ? ` (${skipped})` : problems.length ? '\n  ' + problems.join('\n  ') : ''}`);
  }
  await browser.close();
  fs.writeFileSync(path.join(out, 'results.json'), JSON.stringify(results, null, 2));
  const commit = require('child_process').execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: __dirname, encoding: 'utf8' }).trim();
  fs.writeFileSync(path.join(out, 'report.html'), report(results, { time: new Date().toISOString(), commit }));
  if (record) writeRecord(record, results);
  console.log(`evidence: ${out}`);
  process.exit(results.every((r) => r.ok) ? 0 : 1);
})().catch((e) => { console.error(e); process.exit(2); });

function esc(s) {
  return String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
}

// One self-contained page per run: a test plan and verification record. Each
// case carries the artifacts its own run produced; images are inlined.
function report(results, meta) {
  const status = (r) => (r.skipped ? 'SKIP' : r.ok ? 'ok' : 'FAIL');
  const count = (s) => results.filter((r) => status(r) === s).length;
  const artifact = (a) => {
    const data = fs.readFileSync(path.join(out, a.file));
    if (!a.file.endsWith('.png')) return `<a href="${esc(a.file)}">${esc(a.file)}</a>`;
    const src = `data:image/png;base64,${data.toString('base64')}`;
    return `<figure><img src="${src}" alt="${esc(a.file)}" title="${esc(a.file)}"></figure>`;
  };
  const rows = results.map((r) => {
    const s = status(r);
    const msg = r.skipped ? [r.skipReason] : r.problems;
    return `<tr class="${s}"><td>${esc(r.check)}</td><td class="st">${s}</td><td>${r.ms}ms</td>`
      + `<td>${msg.map((m) => `<pre>${esc(m)}</pre>`).join('')}</td>`
      + `<td class="art">${r.artifacts.map(artifact).join('')}</td></tr>`;
  }).join('\n');
  return `<!doctype html>
<html><head><meta charset="utf-8"><title>e2e ${esc(meta.time)}</title>
<style>body{font:14px system-ui,sans-serif;margin:1em}table{border-collapse:collapse;width:100%}td,th{border-top:1px solid #ccc;padding:.4em;vertical-align:top;text-align:left}pre{margin:0 0 .3em;white-space:pre-wrap;font-size:12px}.st{font-weight:600}.ok .st{color:#060}.FAIL .st{color:#a00}.SKIP .st{color:#668}.FAIL{background:#fff3f3}.art{display:flex;flex-wrap:wrap;gap:.5em;border:0}figure{margin:0}.art img{width:150px;border:1px solid #ccc;cursor:zoom-in}.art img.big{position:fixed;inset:2vh 2vw;width:96vw;height:96vh;object-fit:contain;background:#fff;z-index:9;cursor:zoom-out}</style>
</head><body><h1>e2e ${esc(meta.time)}</h1>
<p>commit ${esc(meta.commit)} against ${esc(base)}: ${results.length} cases, ${count('ok')} ok, ${count('FAIL')} FAIL, ${count('SKIP')} SKIP</p>
<table><tr><th>Case</th><th>Status</th><th>Time</th><th>Message</th><th>Artifacts</th></tr>
${rows}
</table>
<script>document.addEventListener('click',e=>{if(e.target.matches('.art img'))e.target.classList.toggle('big')})</script>
</body></html>
`;
}

function writeRecord(version, results) {
  const dir = path.join(__dirname, 'results');
  fs.mkdirSync(dir, { recursive: true });
  const rows = results.map((r) => `| ${r.check} | ${r.skipped ? 'skip' : r.ok ? 'pass' : 'fail'} | ${r.problems.join('<br>').replace(/\|/g, '\\|') || ''} |`);
  const passed = results.filter((r) => r.ok).length;
  fs.writeFileSync(path.join(dir, `${version}.md`), [
    `# ${version}`, '',
    `Run ${new Date().toISOString()} against ${base}: ${passed} of ${results.length} checks passed.`, '',
    '| Check | Result | Problems |', '| --- | --- | --- |', ...rows, '',
  ].join('\n'));
}
