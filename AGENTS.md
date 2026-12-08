# AGENTS.md

Rules for any agent working in this repository. CLAUDE.md points here so every
agent uses one policy.

## What this is

**archie-frontend** is the archie-platform dashboard. It ships as its own image
(static files on unprivileged nginx) beside the backend image from
archie-core, and each is released independently. Compose and the Helm chart
run both on one host: the ingress sends `/api`, `/oauth2` and `/hooks` to
the backend and every other path here.

`contract/` holds the backend contract this dashboard is checked against: the
OpenAPI document and the validator fixture. `pnpm run contract:sync` copies
them from an archie-core checkout (a sibling directory, or `ARCHIE_CORE`).
Sync and commit them with the change that needs the new API.

## Authority

When sources disagree, the higher one wins: the maintainer's instruction in
this session, then this file, then the code, then GitHub issues. Memories,
comments and old docs are hints; verify them against the code.

## Scope

The dashboard is Vue 3, TypeScript, Pinia and Vue Router, with Tailwind and
vendored shadcn-vue components backed by Reka UI. It talks to the control plane
through src/lib/api.ts. The server owns contracts, authorisation and durable
state; the UI presents them and submits operator choices.

- Fix broken behaviour with the smallest complete change. Finish existing
  features before adding new ones. Do not add an abstraction or dependency for a
  few lines of code.
- Read the affected callers and existing components before editing. Keep feature
  state and behaviour in its feature folder; shared code must have real
  consumers. Do not extract production helpers solely to make them testable.
- Preserve server vocabulary and typed wire values. Do not invent local status,
  action or model catalogues when the server supplies them.
- Keep requests in src/lib/api.ts and shared live updates in the existing store.
  Preserve its authentication, CSRF, timeout and error handling.
- Keep unavailable, loading, empty and failed states distinct. Show failures
  where they occur; an unreadable list must not look like an empty one.
- Async views must discard stale responses after their task, attempt or route
  changes. A setting must save through the API and show its applied state.
- Build in safety. Edits go to a draft and reach the running workflow only when
  you publish.
- Never lose work silently. If two things can write the same state (for example,
  Archie and the operator), lock one out or merge them; never let one silently
  overwrite the other.
- Phone width is a real target. No global CSS rule may deform controls. Desktop
  layouts must collapse cleanly: dropdowns instead of side lists, stacked panes,
  and nothing overlapping the canvas.

## Routing and layout

- Routes are files. `src/pages/` mirrors the URL: a list is `index.vue`, its
  detail is `[id].vue`, and a section's shared frame is `<name>.vue` beside the
  `<name>/` folder. Nav label, description, `section` and `navPath` go in the
  page's `definePage` meta; `pages.json` is generated from it.
- A page's own code lives beside it: `components/` for `.vue` files (excluded
  from routing) and `lib/` for modules. Code used by several pages goes in
  `src/components`, `src/lib` or `src/stores`, never in another page's folder.
- Layouts are `src/layouts`, chosen by `meta.layout`. Change shared chrome there,
  not in a page.
- State that picks a view (a tab, a step) is a route, not `?tab=`. Query strings
  carry filters and selections only.

## Product scope

- Respect the existing feature set. New features honour instructions, policies,
  grants and the access model (ReBAC/ABAC with Cedar). An agent tool never
  reaches further than its caller could through the dashboard.
- Agentic automation, not a coding agent. A repository is one optional input to
  a workflow, not the frame for anything.
- Smallest change first. Reuse what exists, such as the change-review list,
  drafts and the existing MCP bridge, before adding new mechanism.

## Components and interaction

- Build pages only from components/ui and the page frame in src/base (PageHeader
  for a page title and its actions, CodeView for code or a payload with a copy
  button). Use Section for a titled card, SettingRow for a setting, MetadataList
  for label/value pairs, and DataTable for a table with optional columns. Use
  Item for a list row, Field for a form field, Badge and StatusDot for state,
  and Timestamp for times. Use MoreMenu for overflow actions, Empty for empty
  states (including an empty value or result), ReadError for a failed read, and
  Skeleton while loading. Use Trace for an agent's steps and
  CodeBlockCopyButton to copy an ID or value. Use the type scale (text-caption,
  text-label, text-title) instead of pixel sizes.
  Never hand-roll a card, heading, caption, status dot, copy button or date
  format; if a pattern is missing, add it to components/ui with a real consumer
  first.
- Add and update components/ui components with the shadcn-vue CLI, never by
  writing or copying them by hand: `pnpm dlx shadcn-vue@latest add <name>` from
  the repository root, or with the component's registry URL when the maintainer
  provides one. Search the registry before writing a missing pattern yourself,
  and write one only when no registry has it. The CLI runs through `pnpm dlx`,
  so it never joins the application's dependencies.
- Reuse components/ui and surrounding composition patterns before writing new
  markup.
- Use semantic theme tokens, existing variants and cn() for conditional classes.
  Support both themes, compact density and reduced motion.
- Keep controls compact and contextual. Use on-demand panels and inline
  hover/focus icon actions rather than permanent chrome. Do not repeat labels in
  explanatory text or add controls without working behaviour.
- A list page's row is its header: title on the left, then everything that
  picks which rows it lists -- a state selector, a filter -- then its primary
  action on the right, in that order, wrapping on narrow widths. Everything that
  controls the list lives there, once. A control inside a card (a dashboard
  card's own filter) belongs to that card and stays in the card's header.
- A section's navigation belongs in the navbar dropdown when it has one; don't
  repeat it in a strip. Otherwise, a section's strip sits above the page header.
  Each page names itself.
- The breadcrumb names the section a page belongs to; the page's H1 names the
  page. A page that is itself the section's top reads the same word in both.
- Text states a problem or an action, nothing else. Delete lines that only
  describe what the screen already shows (for example, "Compared with the
  current definition", "Same as the current definition", "Refreshed every 5
  seconds", "Showing recent matches…", "Live only").
- A section description names the actor first and states the consequence, not
  what the noun is: "Workflows and chat ask for a model by alias, so repointing an
  alias changes what they run", never "A name workflows ask for, resolved to one
  provider's model". No buried subjects and no dangling participles.
- Do not label a control that explains itself. A switch needs no "Enabled"
  beside it, and `+` needs no "New workflow" next to it. Put the name in the
  accessible name or tooltip.
- Option labels do not repeat their category. Under "Checks", list "Repository",
  "Diff size" and "Diff rules", not "Repository gate".
- Name things after what you are working with. The page sets context, so use
  "Restore default" not "Restore shipped workflows".
- No filler or guidance text. Delete empty-state essays, hints that repeat the
  label, and sentences explaining how the UI works. Don't say the UI hides
  secret values when the control only displays credential names.
- Use Archie's product names. The editor helper is "Build with Archie" or
  "Iterate with Archie", never generic terms like "Ask bar".
- Actions live where their scope lives. Bulk or instance-wide actions (for
  example, restoring defaults) belong on the settings page for that area, not in
  a working view's header menu.
- No side panels for editing workflows. Settings, trigger and steps expand in
  place on the canvas, one at a time, with the main field first and the rest
  tucked away.
- Editor and live view are one surface. Runs show on the same cards you edit.
- Use Select components for a known set of options. Avoid native selects and
  free text. Use the same button and badge styles as the settings pages.
- Preserve keyboard operation, visible focus, accessible names, dialog titles
  and table semantics. A hover action must also be reachable by keyboard.
- Keep filtering and pagination consistent with the server. State limitations
  such as sorting only loaded rows when they affect the operator's decision.
- `@ui-sdk/vue` and `@ui-sdk/core` are adopted incrementally alongside
  `components/ui` (`shadcn-vue` / Reka UI) for high-value interactive
  components and custom behaviours. Before writing or editing `@ui-sdk` code,
  read `node_modules/@ui-sdk/core/skills/ui-sdk/SKILL.md` and
  `node_modules/@ui-sdk/vue/docs/llms.txt` (and `core.md` / `rendering.md` when
  building a custom primitive). Give every `@ui-sdk` control a clear accessible
  name, sync state through change callbacks, and mark destructive actions with
  `data-agent-confirm`.

## Tests

The default is no new test. Add one for a reproduced bug or a change to a
security boundary or workflow contract. A regression must fail on the relevant
assertion before the fix; a test that passes either way gets deleted.

- Test observable behaviour with realistic inputs. Do not test source text,
  imports, wiring, constants, defaults, type shapes, CSS classes, copied labels,
  fakes or call order. A fake may support a behaviour test; it is not the
  subject.
- Use one table-driven test per behaviour. Extend its cases rather than adding
  tests for each branch. Retain meaningful edge cases; reducing the count alone
  is not a cleanup.
- Keep tests fast and cheap to maintain. Test helpers and fixtures belong in
  test/, never in production code solely for tests.
- For mirrored control-plane validators, extend the backend's fixture in
  archie-core and sync it into contract/dashboard-validators.json rather than
  duplicating accept/reject cases in UI-only tests.
- Use browser checks for rendered behaviour. Matching a Vue file with a regex
  does not verify the rendered result. Mocked API checks verify UI behaviour,
  not live service integration; report that distinction.

## Verification and delivery

```bash
pnpm run check         # page catalogue, tests, typecheck and build: the gate
pnpm dev               # Vite, proxying the API to ARCHIE_DEV_API
pnpm audit             # after dependency changes
vale <changed files>   # prose in Markdown and TypeScript comments; vale sync once first
```

- `pnpm run check` gates the commit: `pnpm run check && git commit ...`. Never
  claim a gate result you did not just produce on that exact tree.
- Commit finished work without asking. Stage only your own paths and commit in
  the same command. Conventional Commits scoped by feature folder, short
  messages. Push every commit as soon as you make it.
- dist/ is build output. Never commit it, binaries or scratch files.
- Reuse a running dev server for browser checks. Verify changed interactions,
  not just a screenshot or successful HTTP response. e2e/README.md covers the
  browser checks against a running backend.
- Releases: push a `v*` tag, and CI publishes a signed image to
  ghcr.io/archie-platform/archie-frontend.

## Issues

Track work as issues on this repository (`gh issue`), never in Markdown TODO
files. An issue says what is wrong or wanted and how you know it is done. Label
it with one type (`bug`, `feature`, `task`, `chore`, `epic`, `decision`,
`discovery`) and one priority (`critical`, `high`, `medium`, `low`). Cite the
issue number in commits. File follow-up work you find as an issue; do not fix
it in passing. Backend work is filed on archie-core.

This repository is going public. No host names, IPs, domains, local paths,
emails or credentials in code, tests, comments, commits or issues.

## Working with you

- A clear direction is the go-ahead. Act in the same turn; do not restate the
  plan, offer options, or ask whether to proceed.
- Say each correction once. When you correct something, fix every instance and
  record the rule here so you do not repeat it.
- Delegate to workers when asked, and verify their output. Check for overlap
  before merging, rerun their checks on the combined result, and fix what they
  find.
