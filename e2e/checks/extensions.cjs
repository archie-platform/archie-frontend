// The extension surface end to end: the signed catalogue lists the scripted
// connectors, the installed page shows the seed's connector, the Incus
// install dialog asks for hosts and the structured container rows, and a
// catalogue install of Prometheus ends up installed, running and removable.
const REQUIRED = ["alertmanager", "github", "host", "incus", "prometheus", "semaphore", "servicenow", "vault"];

module.exports = async ({ page, go, shot, fail, skip, settled }) => {
  await go("/");
  const base = new URL(page.url()).origin;

  const catalogueRes = await page.request.get(`${base}/api/extensions/catalogue`);
  if (!catalogueRes.ok()) skip(`catalogue unavailable: ${(await catalogueRes.text()).slice(0, 160)}`);
  const catalogue = await catalogueRes.json();
  const names = new Set(catalogue.map((entry) => entry.name));
  const missing = REQUIRED.filter((name) => !names.has(name));
  if (missing.length) fail(`the catalogue does not list: ${missing.join(", ")}`);

  const installed = await (await page.request.get(`${base}/api/extensions`)).json();
  const demo = installed.find((extension) => extension.name === "demohook");

  // Leave no earlier Prometheus or Incus install in place so the round trip
  // and the Incus dialog start from the marketplace's install state.
  for (const extension of installed.filter((e) => e.package === "prometheus" || e.package === "incus")) {
    await page.request.delete(`${base}/api/installations/${extension.id}`);
  }
  await page.request.delete(`${base}/api/packages/prometheus`);
  await page.request.delete(`${base}/api/packages/incus`);
  // The credential the install fills into its slot, on any stack.
  await page.request.put(`${base}/api/credentials/e2e-install-token`, {
    headers: { "X-Archie-CSRF": "1", Origin: base },
    data: { kind: "bearer", scope: "instance", fields: { token: { value: "e2e-install-secret" } } },
  });

  await go("/settings/extensions");
  const installedTitle = (await page.locator("h1").first().innerText()).trim();
  if (installedTitle !== "Installed") fail(`installed page heading is ${JSON.stringify(installedTitle)}`);
  if (demo) {
    const demoRow = page.getByRole("listitem").filter({ hasText: "Demo hook" }).first();
    await demoRow.waitFor({ timeout: 10000 });
    if (!/Running/.test(await demoRow.innerText())) fail("the installed Demo hook does not read Running");
    if ((await page.locator("main").innerText()).includes(demo.digest)) fail("the installed page prints the full digest");
  }
  await shot("installed");

  // Marketplace lists the catalogue and filters it.
  await go("/settings/extensions/marketplace");
  const marketTitle = (await page.locator("h1").first().innerText()).trim();
  if (marketTitle !== "Marketplace") fail(`marketplace heading is ${JSON.stringify(marketTitle)}`);
  await settled("text=Incus");
  await shot("marketplace");
  const search = page.getByRole("searchbox", { name: "Search extensions" });
  await search.fill("incus");
  await settled();
  if (!(await page.getByRole("listitem").filter({ hasText: "Incus" }).first().isVisible())) fail("searching for incus hides it");
  if (await page.getByRole("listitem").filter({ hasText: "Prometheus" }).count()) fail("searching for incus leaves Prometheus listed");

  // The Incus dialog asks for hosts and renders the container rows.
  await page.getByRole("button", { name: "Install incus" }).click();
  const incusDialog = page.getByRole("dialog", { name: "Install Incus" });
  await incusDialog.waitFor({ timeout: 5000 });
  await settled();
  const incusInstall = incusDialog.getByRole("button", { name: "Install", exact: true });
  if (!(await incusInstall.isDisabled())) fail("Install is enabled for Incus before hosts are named");
  if (!(await incusDialog.getByLabel("Endpoint").count())) fail("the Incus dialog has no Endpoint field");
  if (!(await incusDialog.getByText("network: any host").count())) fail("the dialog does not say the package asks for any host");
  await incusDialog.getByRole("button", { name: "Add row to Containers" }).click();
  if (!(await incusDialog.getByLabel("Project").count())) fail("the Containers row editor has no Project field");
  if (!(await incusDialog.getByLabel("Container").count())) fail("the Containers row editor has no Container field");
  await shot("incus-dialog");
  await page.keyboard.press("Escape");
  await incusDialog.waitFor({ state: "hidden", timeout: 5000 });

  // Install Prometheus from the marketplace, then remove it.
  await search.fill("prometheus");
  await settled();
  await page.getByRole("button", { name: "Install prometheus" }).click();
  const install = page.getByRole("dialog", { name: "Install Prometheus" });
  await install.waitFor({ timeout: 5000 });
  await install.getByLabel("Server URL").fill("https://prometheus.polish.test");
  await install.getByLabel("Hosts").fill("prometheus.polish.test");
  await install.getByLabel("bearer_token.token").click();
  await page.getByRole("option", { name: "e2e-install-token" }).click();
  const submit = install.getByRole("button", { name: "Install", exact: true });
  if (await submit.isDisabled()) fail("Install stays disabled with settings, hosts and credential filled");
  await shot("prometheus-dialog");
  await submit.click();
  await install.waitFor({ state: "hidden", timeout: 30000 });
  await settled();

  await go("/settings/extensions");
  const row = page.getByRole("listitem").filter({ hasText: "prometheus" }).first();
  await row.waitFor({ timeout: 15000 });
  if (!/Running/.test(await row.innerText())) fail("the installed Prometheus does not read Running");
  await shot("installed-prometheus");

  await page.getByRole("button", { name: "Remove prometheus" }).click();
  const confirm = page.getByRole("alertdialog");
  await confirm.waitFor({ timeout: 5000 });
  await confirm.getByRole("button", { name: "Remove", exact: true }).click();
  await confirm.waitFor({ state: "hidden", timeout: 15000 });
  await settled();
  if (await page.getByRole("listitem").filter({ hasText: "prometheus" }).count()) fail("prometheus is still listed after removal");
  const left = await (await page.request.get(`${base}/api/packages`)).json();
  if (left.some((pkg) => pkg.name === "prometheus")) fail("the prometheus package is still accepted after removal");
  await page.request.delete(`${base}/api/credentials/e2e-install-token`, { headers: { "X-Archie-CSRF": "1", Origin: base } });
};
