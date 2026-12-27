<script setup lang="ts">
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { errors } from "@/copy/errors";
import { START_LOCATION, useRoute, useRouter } from "vue-router";

import AccountEntry from "@/accounts/AccountEntry.vue";
import { useAccountsStore } from "@/accounts/accounts";

import ChatDock from "@/chat/ChatDock.vue";
import CommandPalette from "@/components/command-palette/CommandPalette.vue";
import AccountMenu from "@/components/topbar/AccountMenu.vue";
import OrgCrumb from "@/components/topbar/OrgCrumb.vue";
import ChatTopbarButton from "@/chat/ChatTopbarButton.vue";
import ComposerInbox from "@/composer/ComposerInbox.vue";
import AppSidebar from "@/components/AppSidebar.vue";
import SectionCrumb from "@/components/topbar/SectionCrumb.vue";
import Brand from "@/components/topbar/Brand.vue";
import Logo from "@/components/topbar/Logo.vue";
import ConnectionPill from "@/components/topbar/ConnectionPill.vue";
import OfflineRecovery from "@/components/OfflineRecovery.vue";
import { Breadcrumb, BreadcrumbItem, BreadcrumbList, BreadcrumbPage, BreadcrumbSeparator } from "@/components/ui/breadcrumb";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api";
import { createReconnectController, lastFailure, resolveOrgCrumb, unreachable } from "@/lib/reachability";
import { Card } from "@/components/ui/card";
import { SidebarInset, SidebarProvider } from "@/components/ui/sidebar";
import { layoutComponent, resolveLayout } from "@/layouts";
import { TooltipProvider } from "@/components/ui/tooltip";
import { hiddenPaths, navTree } from "@/lib/nav";
import { detailName } from "@/lib/detail-name";
import { pageTitle } from "@/lib/page-title";
import { useOrgStore } from "@/stores/org";
import { useSessionStore } from "@/stores/session";
import { Toaster } from "vue-sonner";
import "vue-sonner/style.css";

const reauthenticate=new URLSearchParams(window.location.search).has("reauth");
const accounts=useAccountsStore();
const orgStore = useOrgStore();
const session = useSessionStore();
const route = useRoute();
const router = useRouter();
const orgCrumbLabel = computed(() => resolveOrgCrumb(orgStore.orgs, orgStore.homeOrg, orgStore.org));
const canvasLayout = computed(() => resolveLayout(route.meta) === "canvas");
const hidden = computed(() => hiddenPaths(session.sections));
const sectionLink = computed(() =>
  route.meta.nav === false && typeof route.meta.navPath === "string"
    ? route.meta.navPath
    : undefined,
);
const inExtensionsRoute = computed(() => route.path.startsWith("/settings/extensions"));
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const detailCrumb = computed(() => {
  if (route.meta.nav !== false || !("id" in route.params) || !route.params.id) return "";
  // The record's own name when the page named it, else a truncated UUID when
  // the route param is a raw UUID.
  if (detailName.value) return detailName.value;
  const id = String(route.params.id);
  return route.name === "run" || UUID_RE.test(id) ? id.slice(0, 8) : id;
});
// Instance Configuration pages name themselves after the section crumb, the way the
// Extensions pages do, so the breadcrumb's last word is the page's own h1.
const settingsPageCrumb = computed(() => {
  if (route.meta.settings !== true || inExtensionsRoute.value || route.path === "/settings" || detailCrumb.value) return "";
  return typeof route.meta.label === "string" ? route.meta.label : "";
});
// The redirect below must not run during the router's first navigation: route
// is still the start location then, so a deep link would be replaced by the
// landing page before it resolves.
const routerReady = ref(false);
void router.isReady().then(() => {
  routerReady.value = true;
});
const main = ref<HTMLElement | null>(null);
const fullPageUnavailable = computed(() => unreachable.value && !orgStore.org);
const reconnect = createReconnectController({
  async probe() {
    if (!accounts.status) {
      await accounts.load();
      return !accounts.error;
    }
    await api.systemHealth();
    return true;
  },
  async onRecovered() {
    if (accounts.status?.user && !reauthenticate) {
      await Promise.allSettled([
        orgStore.loadOrg(true),
        session.loadCapabilities(),
      ]);
      session.connectionRevision += 1;
    }
  },
});
const retryNow = () => void reconnect.retryNow();
// A page the caller may not open is not reachable by URL either: the nav drops
// it, so a bookmark or a chat link must not land on a form whose saves the
// control plane refuses.
watch([() => route.path, hidden], () => {
  if (!routerReady.value) return;
  if (!hidden.value.includes(typeof route.meta.navPath === "string" ? route.meta.navPath : route.path)) return;
  // Home may be hidden too, so land on the first destination that is served.
  const first = navTree(hidden.value).flatMap((node) => (node.kind === "link" ? [node.entry] : node.items))[0];
  void router.replace(first ? first.path : "/account");
});
// The tab keeps the served page's title until the router has resolved the
// address the browser opened: writing one for the start location reads as a
// missing page for as long as that takes.
watch(() => [route.path, accounts.instance, routerReady.value], () => {
  const scope = route.meta.org ? "Organisation Settings" : route.meta.settings ? "Instance Configuration" : "";
  const title = pageTitle(routerReady.value, typeof route.meta.label === "string" ? route.meta.label : "", scope, accounts.instance ?? "", errors.base.notFound.title);
  if (title) document.title = title;
}, { immediate: true });
// A page load keeps focus at the top so the skip link is the first keyboard
// stop; later navigations move focus to the new page.
router.afterEach(async (to, from) => {
  if (from === START_LOCATION || to.path === from.path) return;
  await nextTick();
  main.value?.focus({ preventScroll: true });
});

onMounted(() => {void accounts.load();});
// Start bounded backoff polling whenever startup or runtime requests cannot
// reach the backend, and stop as soon as it recovers or the shell unmounts.
watch(
  () => Boolean(accounts.error) || unreachable.value,
  (isDown) => {
    if (isDown) reconnect.start();
    else reconnect.stop();
  },
  { immediate: true },
);
onBeforeUnmount(() => { reconnect.stop(); });
watch(() => accounts.status?.user, (user) => {
 if (!user || reauthenticate) return;
 session.initialize();
  void orgStore.loadOrg().catch(() => undefined);
  // Asked for once, after the shell is up: the nav paints immediately and
  // loses the entries this process cannot back a moment later, rather than
  // holding the page behind a request. A failed read hides nothing.
  void session.loadCapabilities();
});
</script>

<template>
  <main v-if="!accounts.status" class="flex min-h-[90dvh] flex-col items-center justify-center px-5 py-10">
    <OfflineRecovery
      v-if="accounts.error"
      variant="card"
      show-logo
      :retry-in-seconds="reconnect.retryInSeconds.value"
      :retrying="reconnect.retrying.value"
      :failure="lastFailure"
      :fallback-message="accounts.error"
      @retry="retryNow"
    />
    <Card v-else class="w-full max-w-md gap-0 px-6 py-6 shadow-sm">
      <div class="mb-2"><Logo /></div>
      <p class="mt-2" role="status">Connecting…</p>
    </Card>
  </main>
  <AccountEntry v-else-if="!accounts.status.user || accounts.status.setup_required || reauthenticate" />
  <TooltipProvider v-else :delay-duration="350">
    <SidebarProvider class="bg-workspace">
      <a href="#main-content" class="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-4 focus:z-[60] focus:rounded-md focus:bg-card focus:px-3 focus:py-2">Skip to main content</a>
      <AppSidebar :hidden="hidden" />
      <SidebarInset class="min-w-0 bg-workspace md:ml-[var(--chat-pin-l,0px)] md:mr-[var(--chat-pin-r,0px)]" :class="canvasLayout && 'max-md:h-dvh'">
        <header class="bg-card border-border-strong sticky top-0 z-30 flex h-14 shrink-0 items-center gap-2 border-b px-3 shadow-[var(--shadow-sm)] sm:px-4">
          <Brand />
          <Breadcrumb class="max-md:min-w-0">
            <BreadcrumbList class="flex-nowrap gap-1 sm:gap-1">
              <template v-if="orgCrumbLabel">
                <BreadcrumbSeparator class="max-sm:hidden" />
                <BreadcrumbItem class="max-sm:hidden"><OrgCrumb :label="orgCrumbLabel" /></BreadcrumbItem>
              </template>
              <BreadcrumbSeparator />
              <template v-if="inExtensionsRoute">
                <BreadcrumbItem>
                  <Button as-child variant="ghost" size="sm" class="px-2"><RouterLink to="/settings/extensions">Extensions</RouterLink></Button>
                </BreadcrumbItem>
                <BreadcrumbSeparator class="max-md:hidden" />
                <BreadcrumbItem class="min-w-0 max-md:hidden"><BreadcrumbPage class="truncate">{{ route.meta.label }}</BreadcrumbPage></BreadcrumbItem>
              </template>
              <template v-else>
                <BreadcrumbItem><SectionCrumb :hidden="hidden" :link="sectionLink" /></BreadcrumbItem>
                <template v-if="settingsPageCrumb">
                  <BreadcrumbSeparator class="max-md:hidden" />
                  <BreadcrumbItem class="min-w-0 max-md:hidden"><BreadcrumbPage class="truncate">{{ settingsPageCrumb }}</BreadcrumbPage></BreadcrumbItem>
                </template>
                <template v-if="detailCrumb">
                  <BreadcrumbSeparator class="max-md:hidden" />
                  <BreadcrumbItem class="min-w-0 max-md:hidden"><BreadcrumbPage class="truncate" :class="route.name === 'run' && 'font-mono'">{{ detailCrumb }}</BreadcrumbPage></BreadcrumbItem>
                </template>
              </template>
            </BreadcrumbList>
          </Breadcrumb>
          <div class="ml-auto flex shrink-0 items-center gap-4 max-sm:gap-1">
            <ConnectionPill />
            <CommandPalette :hidden="hidden" />
            <ComposerInbox />
            <ChatTopbarButton v-if="session.sections?.chat !== false" />
            <span><AccountMenu /></span>
          </div>
        </header>
        <!-- Archie not answering is one fact about the deployment, not one per
             panel, so it is said once here and the panels it emptied stay
             quiet until it is back. -->
        <OfflineRecovery
          v-if="unreachable && !fullPageUnavailable"
          variant="bar"
          :retry-in-seconds="reconnect.retryInSeconds.value"
          :retrying="reconnect.retrying.value"
          :failure="lastFailure"
          :fallback-message="errors.common.unavailable"
          @retry="retryNow"
        />
        <div id="main-content" ref="main" tabindex="-1" class="@container scroll-mt-16 w-full flex-1 px-6 py-5 lg:px-8 pb-[calc(var(--chat-dock-clear,6rem)+1rem)] outline-none max-lg:p-4 max-lg:pb-[calc(var(--chat-dock-clear,6rem)+1rem)]"
          :class="canvasLayout ? 'max-md:flex max-md:min-h-0 max-md:flex-col' : 'mx-auto max-w-[1440px]'">
          <div v-if="fullPageUnavailable" class="flex min-h-[60dvh] items-center justify-center py-8">
            <OfflineRecovery
              variant="card"
              :retry-in-seconds="reconnect.retryInSeconds.value"
              :retrying="reconnect.retrying.value"
              :failure="lastFailure"
              :fallback-message="errors.common.unavailable"
              @retry="retryNow"
            />
          </div>
          <!--
            Keyed on the path and its parameters but not the query: a query-only
            change is an entry state, so the page keeps the operator's filters,
            while two different :id values get fresh instances -- without that
            the second id diffs the first one in place and the previous task's
            open tab stays open on the next.
          -->
          <RouterView v-else v-slot="{ Component, route }">
            <component :is="layoutComponent(route.meta)">
              <component :is="Component" :key="route.path" />
            </component>
          </RouterView>
        </div>
      </SidebarInset>
      <ChatDock v-if="session.sections?.chat !== false" />
    </SidebarProvider>
    <Toaster position="bottom-right" rich-colors close-button />
  </TooltipProvider>
</template>
