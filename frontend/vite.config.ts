import react from '@vitejs/plugin-react';
import { copyFileSync, mkdirSync } from 'node:fs';
import { defineConfig } from 'vite';

export default defineConfig({
  base: process.env.BASE_PATH ?? '/',
  plugins: [
    react(),
    // GitHub Pages serves files only, so every route gets its own copy. 404.html covers the rest.
    {
      name: 'static-routes', apply: 'build',
      closeBundle() {
        for (const route of ['register', 'sign-in', 'dashboard']) {
          mkdirSync(`dist/${route}`, { recursive: true });
          copyFileSync('dist/index.html', `dist/${route}/index.html`);
        }
        copyFileSync('dist/index.html', 'dist/404.html');
      },
    },
  ],
});
