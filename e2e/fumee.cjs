// Test de fumée : construit le site, l'ouvre dans Chromium et vérifie qu'il s'affiche sans erreur.
// Usage : npm run test:e2e   (la capture est écrite dans e2e/captures/)
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright');

const PORT = 4173;
const racine = path.join(__dirname, '..');

(async () => {
  const serveur = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: racine, stdio: 'ignore' });
  let code = 1;
  try {
    const url = `http://localhost:${PORT}/`;
    for (let i = 0; i < 50; i++) {
      try { if ((await fetch(url)).ok) break; } catch { /* pas encore prêt */ }
      await new Promise((r) => setTimeout(r, 200));
    }
    const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const page = await nav.newPage({ viewport: { width: 1280, height: 800 } });
    const erreurs = [];
    page.on('pageerror', (e) => erreurs.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
    await page.goto(url);
    await page.waitForTimeout(1500);

    const etat = await page.textContent('#etat');
    const pixels = await page.evaluate(() => {
      const c = document.getElementById('toile');
      window.__axiome.redessiner();
      const t = document.createElement('canvas');
      t.width = 64; t.height = 40;
      const g = t.getContext('2d');
      g.drawImage(c, 0, 0, 64, 40);
      const d = g.getImageData(0, 0, 64, 40).data;
      let clairs = 0;
      for (let i = 0; i < d.length; i += 4) if (d[i] + d[i + 1] + d[i + 2] > 120) clairs++;
      return clairs;
    });
    fs.mkdirSync(path.join(__dirname, 'captures'), { recursive: true });
    await page.screenshot({ path: path.join(__dirname, 'captures', 'etape0.png') });
    await nav.close();

    const verifs = [
      ['aucune erreur dans la page', erreurs.length === 0, erreurs.join(' | ')],
      ['la loi de la pente est affichée', /Pente de la pyramide/.test(etat || ''), etat],
      ['la scène dessine des traits', pixels > 5, `${pixels} zones claires`],
    ];
    for (const [nom, ok, detail] of verifs) console.log(`${ok ? '✓' : '✗'} ${nom}${ok ? '' : ' — ' + detail}`);
    code = verifs.every((v) => v[1]) ? 0 : 1;
  } catch (e) {
    console.error(e);
  } finally {
    serveur.kill();
    process.exit(code);
  }
})();
