import { defineConfig } from 'vite';

// base './' so the build works from any folder (Playgama zip, artifact link, itch.io).
export default defineConfig({
  base: './',
  build: { outDir: 'dist', assetsInlineLimit: 0, chunkSizeWarningLimit: 1600 },
});
