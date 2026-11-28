import type { RouteRecordRaw } from "vue-router";

/**
 * Redirect-only routes that do not correspond to a page component under
 * src/pages/. Merged ahead of the generated file-based routes so static
 * redirects always beat the catch-all 404 route.
 */
export const redirects: RouteRecordRaw[] = [
  {
    path: "/settings",
    redirect: "/settings/models",
    meta: {
      label: "Instance",
      description:
        "Every instance-wide setting: models, prompts, connections, runtime and status.",
    },
  },
  {
    path: "/org/connections",
    name: "org-connections",
    redirect: "/settings/extensions",
    meta: {
      section: "org_config",
      label: "Connections",
      navPath: "/org",
      description: "Extensions and the credentials they use.",
    },
  },
  {
    path: "/org/credential-bindings",
    name: "org-credential-bindings",
    redirect: "/settings/credentials",
    meta: {
      section: "org_config",
      label: "Credential bindings",
      navPath: "/org",
      description: "Credentials the organisation's extensions use.",
    },
  },
  {
    path: "/org/models",
    name: "org-models",
    redirect: "/settings/models",
    meta: {
      section: "org_config",
      label: "Models",
      navPath: "/org",
      description: "The organisation's agent models and aliases.",
    },
  },
  {
    path: "/org/schedules",
    name: "org-schedules",
    redirect: "/events/triggers",
    meta: {
      section: "org_config",
      label: "Schedules",
      navPath: "/org",
      description: "Time triggers that start workflows.",
    },
  },
  {
    path: "/org/alerts",
    name: "org-alerts",
    redirect: "/events/sources",
    meta: {
      section: "org_config",
      label: "Alert webhook",
      navPath: "/org",
      description: "Webhook sources that receive alerts.",
    },
  },
  {
    path: "/org/playbooks",
    name: "org-playbooks",
    redirect: "/workflows",
    meta: {
      section: "org_config",
      label: "Playbooks",
      navPath: "/org",
      description: "Workflows and the events that start them.",
    },
  },
];
