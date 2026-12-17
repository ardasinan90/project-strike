import { defineConfig } from 'vite';

export default defineConfig({
  // Sur GitHub Pages, le site est servi sous /<nom-du-dépôt>/ (fourni par le workflow).
  base: process.env.BASE_PATH ?? '/',
  server: { host: true, port: 5173 },
  build: {
    target: 'es2020',
    chunkSizeWarningLimit: 900,
  },
});
