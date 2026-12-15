import { defineConfig } from "vite";
import VueRouter from "vue-router/vite";
import vue from "@vitejs/plugin-vue";
import tailwindcss from "@tailwindcss/vite";

const apiTarget = process.env.ARCHIE_DEV_API ?? "http://127.0.0.1:8484";

export default defineConfig({
  plugins: [
    VueRouter({
      routesFolder: "src/pages",
      // A page's own components live beside it and are not routes.
      exclude: ["**/components/**"],
      // Tests spin their own vite servers in parallel; writing the same
      // generated file from several of them races and leaves partial output.
      dts: process.env.ARCHIE_ROUTE_DTS === "off" ? false : "src/typed-router.d.ts",
    }),
    vue(),
    tailwindcss(),
  ],
  resolve: {
    alias: {
      "@": new URL("./src", import.meta.url).pathname,
    },
  },
  base: "/",
  build: {
    outDir: "dist",
    emptyOutDir: true,
  },
  server: {
    // Proxies the API to the backend at ARCHIE_DEV_API, the same paths the
    // ingress routes to it in a deployment. changeOrigin stays false so Origin
    // matches Host on mutations.
    proxy: {
      "/api": { target: apiTarget, changeOrigin: false },
      "/healthz": { target: apiTarget, changeOrigin: false },
      "/readyz": { target: apiTarget, changeOrigin: false },
      "/health": { target: apiTarget, changeOrigin: false },
      "/hooks": { target: apiTarget, changeOrigin: false },
      "/oauth2": { target: apiTarget, changeOrigin: false },
    },
  },
});
