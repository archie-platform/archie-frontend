// Every failure message the dashboard writes itself, by feature. Call sites
// dot-walk it, e.g. errors.chat.turn.stop, so the copy is
// changed here and nowhere else.
import { accounts } from "./accounts.ts";
import { app } from "./app.ts";
import { base } from "./base.ts";
import { channels } from "./channels.ts";
import { chat } from "./chat.ts";
import { common } from "./common.ts";
import { components } from "./components.ts";
import { dashboard } from "./dashboard.ts";
import { mappings } from "./mappings.ts";
import { org } from "./org.ts";
import { settings } from "./settings.ts";
import { stores } from "./stores.ts";
import { tasks } from "./tasks.ts";
import { workflows } from "./workflows.ts";

export const errors = {
  accounts,
  app,
  base,
  channels,
  chat,
  common,
  components,
  dashboard,
  mappings,
  org,
  settings,
  stores,
  tasks,
  workflows,
} as const;
