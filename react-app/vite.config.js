import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: { port: 5173 },
  build: {
    // Disable Vite's modulepreload polyfill — it injects ~700 B of vendor
    // code into the entry chunk, which would inflate the "app code" stat
    // since manualChunks() can't relocate it. Modern browsers don't need it.
    modulePreload: { polyfill: false },
    rollupOptions: {
      output: {
        // Split framework code from app code so we can attribute bytes accurately.
        // Vite emits the entry chunk as "index-<hash>.js" (app code) and the
        // shared chunk as "vendor-<hash>.js" (react + react-dom).
        manualChunks(id) {
          if (id.includes("node_modules")) return "vendor";
        },
      },
    },
  },
});
