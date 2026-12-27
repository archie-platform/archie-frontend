// The dialogs and tab panels of the IA map that no route visit reaches: each
// opens from a button or a row menu, so the check drives the click, asserts the
// overlay renders its title, and closes it with Escape. List reads are answered
// here with one realistic row each, because most edit dialogs open from a row;
// everything else falls through to the mocked server. Nothing is submitted.
const WID = '11111111-1111-4111-8111-111111111111';

const WORKFLOW = {
  id: WID,
  name: 'deploy-site',
  version: 2,
  description: 'Deploy the site.',
  repository: 'none',
  enabled: true,
  created_at: '2026-01-01T00:00:00Z',
  body: 'workflow({\n  description: "Deploy",\n  repository: "none",\n}, async (inputs) => {\n  await tools.notify({ title: "Done" });\n});\n',
};

const SOURCE = {
  id: 'src-1',
  scope: 'instance',
  label: 'deploys',
  url: '/hooks/deploys',
  connector: 'webhook',
  key_fields: [],
  token_set: false,
  verification: 'none',
  hmac_secret_set: false,
  signing: 'unsigned',
  capture: false,
};

const TRIGGER = {
  id: 'trg-1',
  name: 'on-deploy',
  source: SOURCE.label,
  source_id: SOURCE.id,
  declared_event_type: 'deploy',
  filter: {},
  workflow_id: WID,
  workflow: WORKFLOW.name,
  enabled: true,
  status: 'armed',
  unsigned: false,
};

const SCHEDULE = {
  id: 'sch-1',
  name: 'nightly',
  kind: 'cron',
  cron: '0 4 * * *',
  time_zone: 'UTC',
  workflow_id: WID,
  workflow: WORKFLOW.name,
  enabled: true,
  status: 'armed',
};

const WORKSPACE = { id: 'ws-1', org_id: 'org-test', name: 'Default', environment: 'prod', version: 1 };
const POLICY = { id: 'policy-1', level: 'org', text: 'Require approval for production deploys.' };
const CREDENTIAL = { id: 'cred-1', name: 'deploy-key', kind: 'api-key', scope: 'instance', fields: { key: 'stored' } };
const MODEL_CLASS = { class: 'chat', default_base_url: '' };

const json = (route, status, body) =>
  route.fulfill({
    status,
    contentType: status >= 400 ? 'application/problem+json' : 'application/json',
    body: JSON.stringify(body),
  });

const run = async ({ page, go, shot, fail, settled, tolerate }) => {
  // Draft reads 404 when none exists, which is the normal case here; the check
  // opens dialogs but never saves, so those 404s are expected.
  tolerate((c) => /\b404\b/.test(c) && /\/api\/(workflows|triggers|schedules)\/[^/?#]+\/draft/.test(c));

  await page.route(/\/api\//, (route) => {
    const url = new URL(route.request().url());
    const p = url.pathname;
    if (p === `/api/workflows/${WID}/draft`) return json(route, 404, { detail: 'no draft' });
    if (p === `/api/workflows/${WID}`) {
      const version = Number(url.searchParams.get('version')) || WORKFLOW.version;
      return json(route, 200, { ...WORKFLOW, version });
    }
    if (p === '/api/workflows') {
      const { body, ...summary } = WORKFLOW;
      return json(route, 200, { workflows: [summary], more: false });
    }
    if (p === '/api/workflow-primitives') {
      return json(route, 200, {
        primitives: [{ name: 'notify', title: 'Notify', description: 'Send a notification.', input_schema: {} }],
        declarations: '',
      });
    }
    if (p === '/api/sources') return json(route, 200, [SOURCE]);
    if (p === '/api/triggers') return json(route, 200, [TRIGGER]);
    if (p === '/api/schedules') return json(route, 200, [SCHEDULE]);
    if (p === '/api/orgs/org-test/workspaces') return json(route, 200, { workspaces: [WORKSPACE] });
    if (p === '/api/access/policies') return json(route, 200, { policies: [POLICY], shipped: [] });
    if (p === '/api/credentials') return json(route, 200, [CREDENTIAL]);
    if (p === '/api/settings/model-classes') return json(route, 200, [MODEL_CLASS]);
    return route.continue();
  });

  const overlayTexts = () =>
    page.evaluate(() =>
      [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')]
        .filter((el) => el.offsetWidth || el.offsetHeight || el.getClientRects().length)
        .map((el) => el.innerText),
    );

  async function expectOverlay(label, title) {
    try {
      await page.waitForFunction(
        () =>
          [...document.querySelectorAll('[role="dialog"], [role="alertdialog"]')].some(
            (el) => el.offsetWidth || el.offsetHeight || el.getClientRects().length,
          ),
        null,
        { timeout: 5000 },
      );
    } catch {
      fail(`${label}: no dialog opened`);
      return;
    }
    const text = (await overlayTexts()).join(' | ');
    if (!text.includes(title)) fail(`${label}: overlay shows "${text.replace(/\n/g, ' ').slice(0, 100)}", missing "${title}"`);
  }

  async function closeOverlay(label) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(250);
    if ((await overlayTexts()).length) fail(`${label}: Escape did not close the overlay`);
  }

  async function openMenu(label, item) {
    await page.getByRole('button', { name: label, exact: true }).click();
    await page.getByRole('menuitem', { name: item }).click();
  }

  async function expectTabPanel(label, pattern) {
    try {
      await page.waitForFunction(
        (re) => {
          const panel = [...document.querySelectorAll('[role="tabpanel"]')].find(
            (el) => el.offsetWidth || el.offsetHeight || el.getClientRects().length,
          );
          return panel && new RegExp(re).test(panel.innerText);
        },
        pattern,
        { timeout: 5000 },
      );
    } catch {
      fail(`${label}: no tab panel matching /${pattern}/ rendered`);
    }
  }

  // Workflows list: the New workflow dialog.
  await go('/workflows');
  await page.getByRole('button', { name: 'New workflow' }).first().click();
  await expectOverlay('new workflow', 'New workflow');
  await shot('new-workflow');
  await closeOverlay('new workflow');

  // Workflow editor: rename and delete overlays, then the History and Runs tabs.
  await go(`/workflows/${WID}`);
  await settled('[role="region"][aria-label="Workflow"]');
  const scriptTab = page.getByRole('tab', { name: 'Script' });
  if ((await scriptTab.getAttribute('aria-selected')) !== 'true') fail('workflow editor: Script tab not selected on load');

  await openMenu('Workflow actions', 'Rename');
  await expectOverlay('rename workflow', `Rename ${WORKFLOW.name}`);
  await shot('rename-workflow');
  await closeOverlay('rename workflow');

  await openMenu('Workflow actions', 'Delete workflow');
  await expectOverlay('delete workflow', `Delete the ${WORKFLOW.name} workflow?`);
  await shot('delete-workflow');
  await closeOverlay('delete workflow');

  await page.getByRole('tab', { name: 'History' }).click();
  await expectTabPanel('workflow history tab', 'v\\d');
  await shot('workflow-history');

  await page.getByRole('tab', { name: 'Runs' }).click();
  await expectTabPanel('workflow runs tab', '.');
  await shot('workflow-runs');

  // Controls: the Chat tools tab panel.
  await go('/controls');
  await page.getByRole('tab', { name: 'Chat tools' }).click();
  await expectTabPanel('controls chat tools tab', '.');
  await shot('controls-chat-tools');

  // Events sources: Add source, then the row's edit dialog.
  await go('/events/sources');
  await page.getByRole('button', { name: 'New source' }).click();
  await expectOverlay('new source', 'Add source');
  await shot('new-source');
  await closeOverlay('new source');

  await openMenu(`${SOURCE.label} actions`, 'Edit connector and verification');
  await expectOverlay('edit source', `Edit ${SOURCE.label}`);
  await closeOverlay('edit source');

  // Events triggers: Add trigger, then the row's edit dialog (draft read 404s).
  await go('/events/triggers');
  await page.getByRole('button', { name: 'New trigger' }).click();
  await expectOverlay('new trigger', 'Add trigger');
  await shot('new-trigger');
  await closeOverlay('new trigger');

  await openMenu(`${TRIGGER.name} actions`, 'Edit');
  await expectOverlay('edit trigger', `Edit ${TRIGGER.name}`);
  await closeOverlay('edit trigger');

  // Events schedules: Add schedule, then the row's edit dialog.
  await go('/events/schedules');
  await page.getByRole('button', { name: 'New schedule' }).click();
  await expectOverlay('new schedule', 'Add schedule');
  await shot('new-schedule');
  await closeOverlay('new schedule');

  await openMenu(`${SCHEDULE.name} actions`, 'Edit');
  await expectOverlay('edit schedule', `Edit ${SCHEDULE.name}`);
  await closeOverlay('edit schedule');

  // Organisation workspaces: the row's Rename workspace dialog.
  await go('/org/workspaces');
  await page.getByRole('button', { name: `Rename ${WORKSPACE.name}` }).click();
  await expectOverlay('rename workspace', 'Rename workspace');
  await shot('rename-workspace');
  await closeOverlay('rename workspace');

  // Organisation policies: New policy, then the row's Edit dialog.
  await go('/org/policies');
  await page.getByRole('button', { name: 'New policy' }).click();
  await expectOverlay('new policy', 'New policy');
  await shot('new-policy');
  await closeOverlay('new policy');

  await page.getByRole('button', { name: 'Edit', exact: true }).first().click();
  await expectOverlay('edit policy', POLICY.id);
  await closeOverlay('edit policy');

  // Instance models: Add alias and Add provider.
  await go('/settings/models');
  await page.getByRole('button', { name: 'Add alias' }).click();
  await expectOverlay('add alias', 'Add alias');
  await shot('add-alias');
  await closeOverlay('add alias');

  await page.getByRole('button', { name: 'Add provider' }).click();
  await expectOverlay('add provider', 'Add provider');
  await closeOverlay('add provider');

  // Instance credentials: Add credential, then the row's Replace dialog.
  await go('/settings/credentials');
  await page.getByRole('button', { name: 'Add credential' }).click();
  await expectOverlay('add credential', 'Add credential');
  await shot('add-credential');
  await closeOverlay('add credential');

  await openMenu(`${CREDENTIAL.name} actions`, 'Replace');
  await expectOverlay('replace credential', `Replace ${CREDENTIAL.name}`);
  await shot('replace-credential');
  await closeOverlay('replace credential');
};

run.meta = {
  viewport: 'desktop',
  section: 'global',
  page: 'overlays',
  route: '/',
  expectation: 'dialogs and tab panels open from their triggers, render their titles, and close cleanly.',
};

module.exports = run;
