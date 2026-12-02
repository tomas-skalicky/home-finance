import react from "@vitejs/plugin-react";
import { defineConfig } from "vite";

export default defineConfig({
  // Served from https://<user>.github.io/home-finance/ (see ADR-0003).
  base: "/home-finance/",
  plugins: [react()],
  // Google accepts sign-in only from authorized origins, and http://localhost:5173 is the one
  // registered for development. Fail instead of silently moving to another port.
  server: { port: 5173, strictPort: true },
  preview: { port: 4173, strictPort: true },
});
