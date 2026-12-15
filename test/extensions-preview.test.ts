import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createSSRApp } from "vue";
import { renderToString } from "vue/server-renderer";
import { createPinia, setActivePinia } from "pinia";
import { createServer } from "vite";
import { fileURLToPath } from "node:url";

process.env.ARCHIE_ROUTE_DTS = "off";

const server = await createServer({
  configFile: fileURLToPath(new URL("../vite.config.ts", import.meta.url)),
  server: { middlewareMode: true },
  appType: "custom",
  logLevel: "error",
});

after(async () => server.close());

test("catalogue extensions expose a preview action separately from install", async () => {
  const { default: Marketplace } = await server.ssrLoadModule("/src/pages/settings/extensions/components/ExtensionsMarketplace.vue");
  const pinia = createPinia();
  setActivePinia(pinia);
  const { useExtensionsStore } = await server.ssrLoadModule("/src/stores/extensions.ts");
  const store = useExtensionsStore();
  store.catalogue = [
    {
      name: "calendar",
      display_name: "Calendar",
      description: "Reads calendar events.",
      contract: "archie.connector.v1",
      group: "integration",
      latest: "1.2.0",
      versions: [
        {
          version: "1.2.0",
          digest: "sha256:abc123",
          grants: { egress: ["calendar.example"], env: ["CALENDAR_TOKEN"], credentials: ["calendar"] },
          added_grants: { egress: [], env: [], credentials: [] },
          added_settings: [],
          changes: [],
          settings: [{ key: "calendar_id", label: "Calendar ID", description: "Calendar to read.", required: true }],
          compatible: true,
          registered: false,
        },
      ],
      installed: false,
      update_available: false,
    },
  ];
  store.catalogueLoaded = true;

  const app = createSSRApp(Marketplace);
  app.use(pinia);
  const html = await renderToString(app);

  assert.ok(html.includes("Details"), "catalogue entry has no preview action");
  assert.ok(html.includes('aria-label="Details for Calendar"'), "preview action has no accessible name");
});

// Guards issue #52: an installed catalogue entry's Installed state leads to an
// uninstall action (a menu, not a one-tap button), and Install is gone.
test("an installed catalogue entry offers uninstall from its Installed menu", async () => {
  const { default: Marketplace } = await server.ssrLoadModule("/src/pages/settings/extensions/components/ExtensionsMarketplace.vue");
  const pinia = createPinia();
  setActivePinia(pinia);
  const { useExtensionsStore } = await server.ssrLoadModule("/src/stores/extensions.ts");
  const store = useExtensionsStore();
  store.catalogue = [
    {
      name: "age",
      display_name: "age",
      description: "Encrypts secrets.",
      contract: "secretengine",
      group: "platform",
      latest: "1.1.1",
      versions: [
        {
          version: "1.1.1",
          digest: "655c9887a8f9852_7ba7",
          grants: { egress: [], env: [], credentials: [] },
          settings: [],
          registered: true,
        },
      ],
      installed: true,
      default_version: "1.1.1",
      update_available: false,
    },
  ];
  store.catalogueLoaded = true;

  const app = createSSRApp(Marketplace);
  app.use(pinia);
  const html = await renderToString(app);

  assert.ok(html.includes('aria-label="Installed actions for age"'), "installed entry has no actions menu");
  assert.ok(!html.includes('aria-label="Install age"'), "installed entry still offers install");
});
