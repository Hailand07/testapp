// Test de fumée : construit le site, l'ouvre dans Chromium et vérifie qu'il s'affiche sans erreur.
// Usage : npm run test:e2e   (la capture est écrite dans e2e/captures/)
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright');

const PORT = 4173;
const racine = path.join(__dirname, '..');

(async () => {
  const serveur = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: racine, stdio: 'ignore', detached: true });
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
    // Mesure de la scène : écart de luminosité (des formes et un ciel sont dessinés, pas un aplat)
    const mesure = () => page.evaluate(() => {
      const c = document.getElementById('toile');
      window.__axiome.redessiner();
      const t = document.createElement('canvas');
      t.width = 64; t.height = 40;
      const g = t.getContext('2d');
      g.drawImage(c, 0, 0, 64, 40);
      const d = g.getImageData(0, 0, 64, 40).data;
      let min = 255, max = 0, somme = 0;
      for (let i = 0; i < d.length; i += 4) {
        const l = (d[i] + d[i + 1] + d[i + 2]) / 3;
        min = Math.min(min, l); max = Math.max(max, l); somme += l;
      }
      return { ecart: max - min, moyenne: somme / (d.length / 4) };
    });
    const dossier = path.join(__dirname, 'captures');
    fs.mkdirSync(dossier, { recursive: true });

    const lumieres = {};
    for (const m of ['aube', 'apresMidi', 'soir', 'nuit']) {
      await page.click(`[data-moment="${m}"]`);
      await page.waitForTimeout(500);
      lumieres[m] = await mesure();
      await page.screenshot({ path: path.join(dossier, `ambiance-${m}.png`) });
    }
    const heureNuit = await page.textContent('#v-heure');

    // La caméra se déplace au clavier (touche physique Z/W)
    const avant = await page.evaluate(() => window.__axiome.camera.position.toArray());
    await page.click('#toile', { position: { x: 640, y: 700 } });
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(600);
    await page.keyboard.up('KeyW');
    const apres = await page.evaluate(() => window.__axiome.camera.position.toArray());
    const deplacement = Math.hypot(apres[0] - avant[0], apres[2] - avant[2]);

    // Le temps qui passe fait avancer l'heure
    await page.click('#passe');
    await page.waitForTimeout(1500);
    const heureApres = await page.textContent('#v-heure');
    await page.click('#passe');

    // L'heure est mémorisée après rechargement
    await page.click('[data-moment="soir"]');
    await page.reload();
    await page.waitForTimeout(800);
    const memorise = await page.getAttribute('[data-moment="soir"]', 'aria-pressed');
    await nav.close();

    const verifs = [
      ['aucune erreur dans la page', erreurs.length === 0, erreurs.join(' | ')],
      ['la loi de la pente est affichée', /Pente de la pyramide/.test(etat || ''), etat],
      ['la scène dessine des formes', lumieres.apresMidi.ecart > 25, `écart ${lumieres.apresMidi.ecart.toFixed(0)}`],
      ['l’après-midi est plus lumineux que la nuit', lumieres.apresMidi.moyenne > lumieres.nuit.moyenne + 20,
        `${lumieres.apresMidi.moyenne.toFixed(0)} contre ${lumieres.nuit.moyenne.toFixed(0)}`],
      ['la nuit reste gris foncé, pas noire', lumieres.nuit.moyenne > 12, `moyenne ${lumieres.nuit.moyenne.toFixed(0)}`],
      ['le bouton Nuit règle l’heure', heureNuit === '23 h 00', heureNuit],
      ['la caméra avance au clavier', deplacement > 0.5, `déplacement ${deplacement.toFixed(2)}`],
      ['le temps passe tout seul', heureApres !== heureNuit, `${heureNuit} → ${heureApres}`],
      ['l’heure est mémorisée', memorise === 'true', memorise],
    ];
    for (const [nom, ok, detail] of verifs) console.log(`${ok ? '✓' : '✗'} ${nom}${ok ? '' : ' — ' + detail}`);
    code = verifs.every((v) => v[1]) ? 0 : 1;
  } catch (e) {
    console.error(e);
  } finally {
    try { process.kill(-serveur.pid); } catch { /* déjà arrêté */ }
    process.exit(code);
  }
})();
