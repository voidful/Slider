import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

/* Browsers refuse module scripts and CORS stylesheets on file://. One classic script and plain links let dist/index.html open with a
   double click, from any folder of a static host, and without a server. */
const opensFromDisk: Plugin = {
  name: "opens-from-disk",
  apply: "build",
  transformIndexHtml: { order: "post", handler: (html) => html.replace(/<script type="module" crossorigin/g, "<script defer").replace(/<link rel="stylesheet" crossorigin/g, '<link rel="stylesheet"') },
};

export default defineConfig({
  base: "./",
  plugins: [react(), opensFromDisk],
  build: {
    modulePreload: false,
    cssCodeSplit: false,
    chunkSizeWarningLimit: 4000,
    rollupOptions: { output: { format: "iife", inlineDynamicImports: true } },
  },
});
