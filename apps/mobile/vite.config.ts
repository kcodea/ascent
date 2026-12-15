import { defineConfig } from 'vite';

// The boot page only (src/boot.ts): the single web page built into the store app. Output goes to `www`, which
// capacitor.config.ts names as the app's built-in web folder. Relative URLs, since the shell serves it from a
// custom origin.
export default defineConfig({
  base: './',
  build: { outDir: 'www', emptyOutDir: true, target: 'es2022', sourcemap: false },
});
