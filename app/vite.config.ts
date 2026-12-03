import vue from "@vitejs/plugin-vue";
import { defineConfig } from "vite";

export default defineConfig(({ mode }) => ({
  // GitHub Pages serves the app from https://<user>.github.io/home-finance/ (see ADR-0003).
  // In the Android app, Capacitor serves the same files from the root of https://localhost.
  base: mode === "android" ? "/" : "/home-finance/",
  plugins: [vue()],
  // Google accepts sign-in only from authorized origins, and http://localhost:5173 is the one
  // registered for development. Fail instead of silently moving to another port.
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
}));
