import {
  createRouter,
  createWebHistory,
  type RouteLocationGeneric,
  type RouteRecordRaw,
} from "vue-router";
import { handleHotUpdate, routes as autoRoutes } from "vue-router/auto-routes";

import { redirects } from "./redirects";

export type { RouteLocationGeneric };
export const routes: RouteRecordRaw[] = [...redirects, ...autoRoutes];

export const router = createRouter({
  history: createWebHistory(),
  routes,
});

if (import.meta.hot) {
  handleHotUpdate(router);
}

export default router;
