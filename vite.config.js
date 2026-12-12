import { defineConfig } from "vite";

export default defineConfig({
  base: "./",
  build: {
    // three.js alone is ~600 kB raw (~150 kB gzipped)
    chunkSizeWarningLimit: 800,
  },
});
