import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  resolve: {
    alias: { "@": fileURLToPath(new URL("./src", import.meta.url)) },
  },
  // Lightning CSS (Vite's own) handles CSS Modules and lowers nesting for
  // older browsers, in dev and build alike.
  css: { transformer: "lightningcss" },
  ssgOptions: {
    // Don't set script: "async": the client bundle reads
    // window.__VITE_REACT_SSG_HASH__ from an inline <script> at the end of
    // <body>, and an async module script can run before the parser gets
    // there, breaking hydration. The default (deferred) keeps the order.
    //
    // /contraband/habi -> /contraband/habi/index.html, as GitHub Pages serves it.
    dirStyle: "nested",
  },
});
