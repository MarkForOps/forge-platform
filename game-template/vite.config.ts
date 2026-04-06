import { defineConfig } from "vite";
import { viteSingleFile } from "vite-plugin-singlefile";

/**
 * Forge per-game build config.
 *
 * viteSingleFile inlines the entire JS bundle + CSS into dist/index.html,
 * producing a completely self-contained file — the same characteristic as
 * the legacy scaffold HTML, but now with a proper module system and
 * Capacitor-ready build pipeline.
 *
 * Phaser is NOT bundled — it is loaded via CDN <script> tag in index.html,
 * which is faster and avoids a ~3 MB bundle size hit.
 */
export default defineConfig({
  plugins: [viteSingleFile()],
  build: {
    outDir: "dist",
    emptyOutDir: true,
    target: "es2020",
    rollupOptions: {
      // Suppress noisy warnings about Phaser used as an implicit global.
      // It is intentionally loaded via CDN before the bundle runs.
      onwarn(warning, warn) {
        if (
          warning.code === "THIS_IS_UNDEFINED" ||
          (warning.message && warning.message.includes("Phaser"))
        ) return;
        warn(warning);
      },
    },
  },
});
