import assert from "node:assert/strict";
import { after, test } from "node:test";
import { createSSRApp, defineComponent, h } from "vue";
import { renderToString } from "vue/server-renderer";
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

async function render(props: { message: string; sessionExpired?: boolean }): Promise<string> {
  const { default: ActionError } = await server.ssrLoadModule("/src/components/ui/action-error/ActionError.vue");
  const Host = defineComponent({
    setup() {
      return () => h(ActionError, props);
    },
  });
  return renderToString(createSSRApp(Host));
}

test("an action failure renders its message, and the way back in only when the session expired", async () => {
  const refused = await render({ message: "Refused" });
  assert.ok(refused.includes("Refused"));
  assert.ok(refused.includes('role="alert"'));
  assert.ok(!refused.includes("reauth=1"));

  const expired = await render({ message: "Session expired", sessionExpired: true });
  assert.ok(expired.includes('href="/?reauth=1"'));

  const quiet = await render({ message: "" });
  assert.ok(!quiet.includes('role="alert"'));
});
