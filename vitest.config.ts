import { fileURLToPath } from "node:url";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    // Tests run against the sources of sibling packages, not their build output.
    alias: {
      "drawqr-strokes": fileURLToPath(new URL("./packages/strokes/src/index.ts", import.meta.url)),
      drawqr: fileURLToPath(new URL("./packages/drawqr/src/index.ts", import.meta.url)),
    },
  },
  test: {
    include: ["packages/*/test/**/*.test.ts"],
  },
});
