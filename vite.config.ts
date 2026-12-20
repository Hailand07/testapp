import { defineConfig } from 'vitest/config';

// base relative : le site fonctionne quel que soit l'hébergement choisi (Vercel ou GitHub Pages).
export default defineConfig({
  base: './',
  test: { include: ['tests/**/*.test.ts'] },
});
