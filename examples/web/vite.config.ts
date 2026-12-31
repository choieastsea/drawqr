import { fileURLToPath } from "node:url";
import { defineConfig } from "vite";

const source = (path: string) => fileURLToPath(new URL(path, import.meta.url));

export default defineConfig({
  resolve: {
    // Run against the packages' sources so edits show up without a build.
    alias: {
      "drawqr-strokes": source("../../packages/strokes/src/index.ts"),
      drawqr: source("../../packages/drawqr/src/index.ts"),
    },
  },
  // harfbuzzjs finds its .wasm next to its own module; pre-bundling would move the module away.
  optimizeDeps: { exclude: ["harfbuzzjs"] },
  server: { fs: { allow: ["../.."] } },
});
