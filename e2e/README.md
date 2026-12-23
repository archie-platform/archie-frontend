# e2e

Browser checks of the dashboard against a running backend, run by hand or by
an agent, never by CI. They need a disposable backend with its own PostgreSQL
database, the Vite dev server and Chromium.

| File | What it does |
| --- | --- |
| `seed.sh` | Seeds the backend through the dashboard API (`seed.cjs` holds the steps); safe to rerun |
| `webhook-send.sh` | Sends sample webhook deliveries by hand |
| `run.cjs` | Runs `checks/*.cjs` in Chromium; screenshots, `report.json`, `results.json` and `report.html` to `out/<stamp>/` |
| `lib/audit-helpers.cjs` | Canonical check labels, passive telemetry, DOM health checks and light/dark `captureRoute` |
| `checks/` | One module per behaviour |
| `results/` | One committed report per release |

## Run

Start a disposable backend (see the archie-core repository) and point Vite at
it:

```bash
ARCHIE_DEV_API=http://127.0.0.1:8484 pnpm dev
ARCHIE_E2E_API=http://127.0.0.1:8484 bash e2e/seed.sh
node e2e/run.cjs                             # list available checks
node e2e/run.cjs audit                       # one check
node e2e/run.cjs all                         # all checks
node e2e/run.cjs --mocked ia-parity          # built-in mocked API server against dist/
node e2e/run.cjs --headed accessibility      # watch a check in Chromium
```

The seed installs a scripted demo connector (manifest and script in `seed.cjs`)
and arms a trigger on the shipped investigate workflow, so a delivery runs it.
Without the seed the `seeded` and `events-inspector` checks skip.

Against a stack whose account password is not to hand, pass a session cookie
value instead of signing in: `ARCHIE_E2E_SESSION_TOKEN=<archie_session value>`.
The checks that assert the seed's fixture skip there.

| Check | What it guards |
| --- | --- |
| `routes` | Every static route loads, renders an h1, fits 1440 and has no stray whitespace |
| `phone-overflow` | Every static route fits 390 with no clipped control |
| `seeded` | The seed's source, event type, mapping, trigger, capture and run are listed |
| `events-inspector` | A capture keeps its deleted source's label; the detail shows the payload |
| `workflow-editor` | The editor renders the workflow script and the run dialog opens |
| `proposal-change` | A proposal's Change section renders the workflow source, not escaped JSON |
| `decisions-width` | The access decisions table fits 1440 and nothing scrolls sideways |
| `audit` | The audit log lists the events the API recorded |
| `ia-parity` | Sidebar, breadcrumb switcher, command palette and top-level headings agree |
| `accessibility` | Controls are named, headers scoped, dialogs named and Escape closes them |
| `chat-dock` | The dock opens in a pinned split, hides and reopens, and fits 390 |

Headless is the default. `--headed` opens visible Chromium and slows browser
actions to 150ms so you can follow them; assertions and saved evidence are the
same in both modes. The terminal prints each check before it starts. Headed mode
requires a graphical desktop.

The seed creates a local test administrator: `operator@example.test`, password
`archie-local-e2e-password`. Use it at `http://localhost:5173`; the browser
checks sign in with the same account. These are test fixtures for this
loopback-only stack. To use an existing test account, set `ARCHIE_E2E_EMAIL`
and `ARCHIE_E2E_PASSWORD` for both seeding and browser checks. Seeding never
resets an existing account or deletes test data.

The first run needs `pnpm install --dir e2e` and `pnpm --dir e2e exec playwright
install chromium`. The cloud environment ships Chromium and Playwright
preinstalled; run with `NODE_PATH=$(pnpm root -g)`.

## Mocked settings review

With the dashboard running on local Vite and the browser dependencies installed,
run `node e2e/settings-save.cjs http://127.0.0.1:5173`. Playwright intercepts the
API in the browser; this check needs neither sign-in nor a running backend.
Set `CHROME_BIN` to use an installed Chromium instead of Playwright's browser.

## Single-binary smoke check

Point this check at an already running, disposable `archie` instance with its
own PostgreSQL database and no external delivery connectors. Set
`ARCHIE_SMOKE_TOKEN` to that instance's bootstrap token and
`ARCHIE_SMOKE_URL` to its IPv4 loopback URL (for example
`http://127.0.0.1:8080`), then run:

```bash
node e2e/archie-smoke.cjs
```

The check saves a workflow and a one-minute schedule, then verifies that its
run links back to the schedule event and appears in the composer. It disables
the schedule after the check but leaves records for inspection. The check needs
no model or forge.
If Archie is running in WSL and its loopback URL is not reachable from
Windows, run the check with Node in the same Linux environment as Archie.
If the schedule starts but the run does not finish, check the `events` and
`runs` logs; readiness alone does not verify that either worker can claim work.

## Release evidence

```bash
node e2e/run.cjs --record v1.54.0 all
```

writes `results/v1.54.0.md`, the pass, fail or skip of every check for
that release. Commit it with the release. Screenshots stay in `out/`.

## Writing a check

A module in `checks/` exports `async ({ page, go, shot, fail, skip, settled, attach, tolerate })`.

- `go(path)` loads a dashboard route: `waitUntil: 'load'` plus 1200ms.
  Wait for elements, never for `networkidle`: the event stream never goes idle.
- `shot(label)` saves `<check>-<kebab>[-<w>x<h>].png` after a short settle,
  and records `{file, w, h, check}` in the manifest. The label becomes a slug,
  so `shot('/')` becomes `routes-home.png`; a viewport other than the
  1440x900 default adds a suffix (`-390x844`). Repeated labels get `-2`,
  `-3`, so the test runner keeps every capture.
- `fail(msg)` records a problem without stopping.
- `skip(reason)` stops the check and records a skip: a missing
  precondition, never a failure.
- `tolerate(re)` ignores console errors matching `re`, for a response the page survives by design.
- `attach(name, data)` saves a non-image artifact as `<check>-<name>`.
- `settled(sel?)` waits for a selector or URL, then settles briefly.
  It is the test runner's wait; checks need no capture wrapper or
  ad-hoc sleeps around screenshots.

Each check gets a fresh page at 1440x900 with the login `storageState`;
a check that needs a phone viewport resizes it itself to 390x844.
Those are the only two viewports in use. A throw, a `fail`, or any
console or page error fails the check. One module covers one behaviour.
Families share a prefix: `audit-*` for the audit page (redirect,
filters, revert, runtime, views-export, retention-live, phone), and
`workflow-*` for the canvas (loading, validation, phone-layout, logic).
`chat-composer` covers chat input, and `chat-dock-*` covers the chat dock (pin,
drag-cancel, layout, resize, drafts, picker, phone).

`routes` loads every static route and flags text with stray leading,
trailing or doubled spaces. `seeded` checks the seed is visible.
`routes` visits `/logs` but the whitespace lint skips it: log lines are
data, not copy.

## Output

Every run writes `out/<stamp>/` with light and dark screenshots under
`shots/`, `report.json` (run metadata, `iaParity` matrix, canonical check
labels, telemetry and relative image paths), `results.json` (raw per-check
manifest) and `report.html` (standalone interactive sign-off report with
persisted review state under `localStorage` key `archie.e2e.review.<stamp>`).
Copy or sync the whole `out/<stamp>/` directory and the report travels with
its images.

At report generation time, any gitignored `e2e/plugins/*.local.js` files are
sorted alphabetically and inlined before `</body>` in `report.html`. Plugins
extend the UI through `window.E2EReport`:

- `window.E2EReport.data` — parsed `report.json`
- `window.E2EReport.buildPrompt(check, notes)` — formatted investigation prompt
- `window.E2EReport.registerInvestigateAction({ id, label, primary?, run })` — adds a button inside each card's Investigate panel; `run` receives `{ check, notes, prompt, report, setFlagged, setStatus, showFallback }`
- `window.E2EReport.registerToolbarAction({ id, label, onClick })` — adds a header toolbar button

`ARCHIE_E2E_TITLE` sets the report title. `attach(name, data)` adds a
non-image artifact to the current check; a failed check also gets a `failure`
screenshot.

Exits: 0 when every check passes or skips, 1 when any check fails,
2 when the test runner itself errors. `ARCHIE_E2E_URL` points the run at
a dashboard other than `http://localhost:5173`.
