import { defineConfig } from 'vitest/config';

// base relative : le site fonctionne quel que soit l'hébergement choisi (Vercel ou GitHub Pages).
// Deux pages : l'univers (index.html) et l'atelier de la v1, gardé à part (atelier.html).
export default defineConfig({
  base: './',
  build: { rollupOptions: { input: { univers: 'index.html', atelier: 'atelier.html', planche: 'planche.html', marcheur: 'marcheur.html', personnage: 'personnage.html', armes: 'armes.html' } } },
  test: { include: ['tests/**/*.test.ts'], testTimeout: 20000 },
});
