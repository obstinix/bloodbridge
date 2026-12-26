import react from '@vitejs/plugin-react';
import { copyFileSync } from 'node:fs';
import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [
    react(),
    // GitHub Pages serves 404.html for unknown paths, which lets a refresh work on any route.
    { name: 'pages-fallback', apply: 'build', closeBundle: () => copyFileSync('dist/index.html', 'dist/404.html') },
  ],
});
