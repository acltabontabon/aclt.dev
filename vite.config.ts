import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig(({ isSsrBuild }) => ({
  plugins: [react()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  // Lightning CSS (Vite's own) handles CSS Modules and lowers nesting for
  // older browsers, in dev and build alike.
  css: { transformer: "lightningcss" },
  build: { copyPublicDir: !isSsrBuild },
}));
