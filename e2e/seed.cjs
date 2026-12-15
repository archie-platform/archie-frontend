// Seed a running backend through the dashboard's own HTTP API, so the seed
// exercises real validation. Safe to run again: each step skips what exists.
// Run through seed.sh (which passes the backend URL and the test account).
const base = process.env.ARCHIE_E2E_API || 'http://localhost:8484';
const email = process.env.ARCHIE_E2E_EMAIL || 'operator@example.test';
const password = process.env.ARCHIE_E2E_PASSWORD || 'archie-local-e2e-password';
const publicURL = process.env.ARCHIE_E2E_URL || 'http://localhost:5173';

let cookie = '';
async function call(method, path, body) {
  const res = await fetch(base + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      'X-Archie-CSRF': '1',
      Origin: base,
      ...(cookie ? { Cookie: cookie } : {}),
    },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const setCookie = res.headers.get('set-cookie');
  if (setCookie) cookie = setCookie.split(';')[0];
  const text = await res.text();
  if (!res.ok) throw new Error(`${method} ${path} -> ${res.status}: ${text.slice(0, 300)}`);
  return text ? JSON.parse(text) : undefined;
}
const get = (path) => call('GET', path);
const post = (path, body = {}) => call('POST', path, body);
const put = (path, body = {}) => call('PUT', path, body);

// A scripted connector: intake turns each delivery into a ping event, with the
// payload's own n and hello fields, so a check can send deliveries by hand.
const demoManifest = {
  name: 'demohook',
  version: '1.0.0',
  display_name: 'Demo hook',
  description: 'Accepts test deliveries and turns them into ping events.',
  grants: { secrets: ['token'] },
  events: [{ name: 'ping', schema: { type: 'object' } }],
  capabilities: { intake: true },
  webhook: { scheme: 'bearer', header: 'Authorization', prefix: 'Bearer ', secret: 'token' },
};
const demoScript = `function intake(req) {
  var body = JSON.parse(req.payload || '{}');
  return [{ type: 'ping', source_event_id: String(body.n || 1), fields: { hello: String(body.hello || '') } }];
}`;

async function main() {
  const status = await get('/api/auth/status');
  if (status.setup_required) {
    await post('/api/auth/setup', { email, password, display_name: 'E2E operator', public_url: publicURL });
  } else {
    await post('/api/auth/login', { email, password }).catch((err) => {
      throw new Error(`${err.message}\nSet ARCHIE_E2E_EMAIL and ARCHIE_E2E_PASSWORD to this test stack's account credentials.`);
    });
  }

  // The connector the seed source uses, its credential and its installation.
  const packages = await get('/api/packages');
  if (!packages.some((p) => p.name === demoManifest.name)) {
    await post('/api/packages', { manifest: demoManifest, script: demoScript });
  }
  const credentials = await get('/api/credentials');
  if (!credentials.some((c) => c.name === 'e2e-token')) {
    await put('/api/credentials/e2e-token', { kind: 'bearer', scope: 'instance', fields: { token: { value: 'e2e-webhook-token' } } });
  }
  const connectors = await get('/api/connectors');
  if (!connectors.some((c) => c.name === demoManifest.name)) {
    await post('/api/installations', {
      package: demoManifest.name,
      scope: 'instance',
      enabled: true,
      credentials: { token: 'e2e-token' },
    });
  }

  const sources = await get('/api/sources');
  let source = sources.find((s) => s.label === 'e2e-hook');
  if (!source) {
    source = await post('/api/sources', { label: 'e2e-hook', connector: demoManifest.name, verification: 'none' });
    await post(`/api/sources/${source.id}/approve-unsigned`);
  } else if (source.connector !== demoManifest.name || source.verification !== 'none') {
    await put(`/api/sources/${source.id}`, { connector: demoManifest.name, verification: 'none' });
    await post(`/api/sources/${source.id}/approve-unsigned`);
  }

  const types = (await get('/api/event-types')).event_types;
  let eventType = types.find((t) => t.name === 'ping' && t.source_id === source.id);
  if (!eventType) {
    eventType = await post('/api/event-types', {
      source_id: source.id,
      name: 'ping',
      rule: { headers: [], payload: [{ path: 'hello', op: 'equals', value: 'world' }] },
      example: { headers: {}, body: JSON.stringify({ hello: 'world', n: 1 }) },
    });
  }

  const mappings = (await get('/api/mappings')).mappings;
  let mapping = mappings.find((m) => m.name === 'e2e-ping');
  if (!mapping) {
    mapping = await post('/api/mappings', {
      name: 'e2e-ping',
      source_id: source.id,
      event_type_id: eventType.id,
      fields: [{ name: 'hello', path: 'hello', type: 'string', required: true }],
    });
  }

  const workflows = await get('/api/workflows');
  const workflow = workflows.find((w) => w.name === 'investigate');
  const triggers = await get('/api/triggers');
  let trigger = triggers.find((t) => t.name === 'e2e-ping');
  if (!trigger && workflow) {
    trigger = await post('/api/triggers', {
      name: 'e2e-ping',
      source_id: source.id,
      declared_event_type: 'ping',
      workflow_id: workflow.id,
      event_type_id: eventType.id,
      mapping_id: mapping.id,
      owner: 'E2E operator',
      purpose: 'Starts an investigation for each e2e delivery.',
      pending: true,
    });
    if (trigger.status === 'pending_approval') {
      await post(`/api/triggers/${trigger.id}/approve`);
    }
  }

  // One delivery, so the event, capture and dispatch pages have a real row,
  // and a second once the trigger is armed, so the runs page does too.
  const send = async (n) => {
    const res = await fetch(`${base}/hooks/id/${source.id}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ hello: 'world', n }),
    });
    if (!res.ok) throw new Error(`delivery -> ${res.status}: ${await res.text()}`);
  };
  const captures = await get('/api/captures?limit=100');
  if (!captures.captures.some((c) => c.source === 'e2e-hook')) await send(1);
  const runs = await get('/api/runs?limit=5');
  if (!runs.length) {
    await send(2 + Math.floor(Date.now() / 1000));
    await new Promise((r) => setTimeout(r, 1000));
  }

  // A source that delivered once and was then deleted: its capture keeps the
  // label it arrived under, which the inspector check reads.
  const retiredLabel = 'e2e-retired';
  let retired = (await get('/api/sources')).find((s) => s.label === retiredLabel);
  if (!retired) {
    // Only recreate it when no capture with its label was kept: a second
    // delivery would add rows the checks do not look for.
    const kept = (await get('/api/captures?limit=100')).captures.some((c) => c.source === retiredLabel);
    if (!kept) {
      retired = await post('/api/sources', { label: retiredLabel, connector: demoManifest.name, verification: 'none' });
      await post(`/api/sources/${retired.id}/approve-unsigned`);
      const res = await fetch(`${base}/hooks/id/${retired.id}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ hello: 'retired', n: 1 }),
      });
      if (!res.ok) throw new Error(`retired delivery -> ${res.status}: ${await res.text()}`);
      await call('DELETE', `/api/sources/${retired.id}`);
    }
  } else {
    await call('DELETE', `/api/sources/${retired.id}`);
  }

  const sourcesNow = await get('/api/sources');
  const typesNow = (await get('/api/event-types')).event_types;
  const triggersNow = await get('/api/triggers');
  console.log(`seeded: ${sourcesNow.length} sources, ${typesNow.length} event types, ${triggersNow.length} triggers`);
}

main().catch((err) => {
  console.error(err.message);
  process.exit(1);
});
