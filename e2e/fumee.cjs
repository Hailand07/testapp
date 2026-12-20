// Test de bout en bout : construit le site, l'ouvre dans Chromium et vérifie l'Atelier et l'ambiance.
// Usage : npm run test:e2e   (les captures sont écrites dans e2e/captures/)
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const { chromium } = require('playwright');

const PORT = 4173;
const racine = path.join(__dirname, '..');
const dossier = path.join(__dirname, 'captures');

(async () => {
  const serveur = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: racine, stdio: 'ignore', detached: true });
  let code = 1;
  const verifs = [];
  const verifier = (nom, ok, detail = '') => verifs.push([nom, !!ok, detail]);
  try {
    const url = `http://localhost:${PORT}/`;
    for (let i = 0; i < 50; i++) {
      try { if ((await fetch(url)).ok) break; } catch { /* pas encore prêt */ }
      await new Promise((r) => setTimeout(r, 200));
    }
    const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    const page = await nav.newPage({ viewport: { width: 1360, height: 860 } });
    const erreurs = [];
    page.on('pageerror', (e) => erreurs.push(e.message));
    page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
    await page.goto(url);
    await page.waitForTimeout(1500);
    fs.mkdirSync(dossier, { recursive: true });

    const A = (f) => page.evaluate(f);
    const nbFormes = () => A(() => window.__axiome.atelier.formes.length);
    const choisie = () => A(() => window.__axiome.atelier.selectionnee);

    // Luminosité moyenne de la scène, et écart (des formes sont dessinées, pas un aplat)
    const mesure = () => A(() => {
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

    // 1. Scène d'exemple au premier lancement
    verifier('la scène d’exemple est chargée (6 formes)', (await nbFormes()) === 6, String(await nbFormes()));

    // 2. Ambiance : après-midi plus lumineux que la nuit, nuit gris foncé
    await page.click('[data-moment="apresMidi"]');
    await page.waitForTimeout(300);
    const midi = await mesure();
    await page.click('[data-moment="nuit"]');
    await page.waitForTimeout(300);
    const nuit = await mesure();
    verifier('la scène dessine des formes', midi.ecart > 25, `écart ${midi.ecart.toFixed(0)}`);
    verifier('l’après-midi est plus lumineux que la nuit', midi.moyenne > nuit.moyenne + 15, `${midi.moyenne.toFixed(0)} / ${nuit.moyenne.toFixed(0)}`);
    verifier('la nuit reste gris foncé, pas noire', nuit.moyenne > 12, nuit.moyenne.toFixed(0));
    await page.click('[data-moment="soir"]');

    // 3. Choisir une forme en cliquant dessus (la pyramide, au centre)
    const ecran = await A(() => {
      const a = window.__axiome;
      const p = a.camera.position.clone();
      const v = p.set(0, 0.6, 0).project(a.camera);
      return { x: (v.x + 1) / 2 * innerWidth, y: (1 - v.y) / 2 * innerHeight };
    });
    await page.mouse.click(ecran.x, ecran.y);
    await page.waitForTimeout(200);
    verifier('un clic sur la pyramide la choisit', (await choisie())?.type === 'pyramide', JSON.stringify((await choisie())?.type));
    const pente = await page.textContent('#i-pente');
    verifier('la pente de la pyramide est affichée (41,2°)', /41,2°/.test(pente || ''), pente);
    await page.screenshot({ path: path.join(dossier, 'atelier-pyramide.png') });

    // 3 bis. Tirer la poignée de l'axe X déplace la pyramide
    const poignee = await A(() => {
      const cam = window.__axiome.camera;
      const V = cam.position.constructor;
      // Échelle des poignées : distance × tan(fov / 2) × 0,32 ; la tige X va de 0,15 à 1,05.
      const f = cam.position.length() * Math.tan((Math.PI * cam.fov) / 360) * 0.32;
      const proj = (x) => { const v = new V(x, 0, 0).project(cam); return { x: ((v.x + 1) / 2) * innerWidth, y: ((1 - v.y) / 2) * innerHeight }; };
      return { a: proj(0.6 * f), b: proj(0.6 * f + 2) };
    });
    await page.mouse.move(poignee.a.x, poignee.a.y);
    await page.mouse.down();
    for (let i = 1; i <= 10; i++) {
      await page.mouse.move(poignee.a.x + ((poignee.b.x - poignee.a.x) * i) / 10, poignee.a.y + ((poignee.b.y - poignee.a.y) * i) / 10);
    }
    await page.mouse.up();
    await page.waitForTimeout(150);
    const deplacee = (await choisie())?.position;
    await page.screenshot({ path: path.join(dossier, 'atelier-poignees.png') });
    verifier('tirer la poignée X déplace la pyramide', deplacee && Math.abs(deplacee[0] - 2) < 0.3 && deplacee[2] === 0, JSON.stringify(deplacee));

    // 4. Ajouter un cube et changer sa largeur dans l'inspecteur
    await page.click('[data-ajout="cube"]');
    await page.waitForTimeout(200);
    verifier('le bouton Cube ajoute un cube et le choisit', (await nbFormes()) === 7 && (await choisie())?.type === 'cube');
    await page.fill('#i-d-largeur', '5');
    await page.press('#i-d-largeur', 'Enter');
    await page.waitForTimeout(150);
    verifier('la largeur tapée est appliquée', (await choisie())?.dims.largeur === 5, String((await choisie())?.dims.largeur));

    // 5. Annuler, rétablir
    await page.click('#toile', { position: { x: 700, y: 820 } }); // quitte le champ ; clic dans le vide
    await page.keyboard.press('Control+z');
    const apresAnnuler = await A(() => window.__axiome.atelier.formes.find((f) => f.type === 'cube' && f.nom === 'Cube 2')?.dims.largeur);
    await page.keyboard.press('Control+Shift+z');
    const apresRetablir = await A(() => window.__axiome.atelier.formes.find((f) => f.type === 'cube' && f.nom === 'Cube 2')?.dims.largeur);
    verifier('Ctrl+Z annule, Ctrl+Maj+Z rétablit', apresAnnuler === 2 && apresRetablir === 5, `${apresAnnuler} → ${apresRetablir}`);

    // 6. Surface par équation : erreur claire, puis un exemple
    await page.click('[data-ajout="surface"]');
    await page.waitForTimeout(200);
    await page.fill('#i-equation', 'x + y');
    await page.waitForTimeout(100);
    const message = await page.textContent('#i-message');
    verifier('une équation fausse donne un message clair', /Variable inconnue : y/.test(message || ''), message);
    await page.click('[data-equation*="exp"]');
    await page.waitForTimeout(300);
    verifier('un exemple d’équation s’applique', /exp/.test((await choisie())?.equation || ''), (await choisie())?.equation);
    await page.screenshot({ path: path.join(dossier, 'atelier-surface.png') });

    // 7. Supprimer au clavier
    const avant = await nbFormes();
    await page.click('#toile', { position: { x: 700, y: 820 } });
    await page.click('[data-ajout="sphere"]');
    await page.waitForTimeout(150);
    await page.keyboard.press('Delete');
    verifier('Suppr retire la forme choisie', (await nbFormes()) === avant, `${avant} → ${await nbFormes()}`);

    // 8. Ajouter chaque type sans erreur
    for (const t of ['pyramide', 'cylindre', 'cone', 'rampe', 'escalier', 'trou']) await page.click(`[data-ajout="${t}"]`);
    await page.waitForTimeout(300);

    // 9. La caméra avance au clavier (touche physique Z/W)
    await page.keyboard.press('Escape');
    const c0 = await A(() => window.__axiome.camera.position.toArray());
    await page.keyboard.down('KeyW');
    await page.waitForTimeout(500);
    await page.keyboard.up('KeyW');
    const c1 = await A(() => window.__axiome.camera.position.toArray());
    verifier('la caméra avance au clavier', Math.hypot(c1[0] - c0[0], c1[2] - c0[2]) > 0.5);

    // 10. Mémoire : la scène et l'heure survivent au rechargement
    const total = await nbFormes();
    await page.waitForTimeout(500);
    await page.reload();
    await page.waitForTimeout(1000);
    verifier('la scène est mémorisée', (await nbFormes()) === total, `${total} → ${await nbFormes()}`);
    verifier('l’heure est mémorisée', (await page.getAttribute('[data-moment="soir"]', 'aria-pressed')) === 'true');

    verifier('aucune erreur dans la page', erreurs.length === 0, erreurs.join(' | '));
    await nav.close();

    for (const [nom, ok, detail] of verifs) console.log(`${ok ? '✓' : '✗'} ${nom}${ok ? '' : ' — ' + detail}`);
    code = verifs.every((v) => v[1]) ? 0 : 1;
  } catch (e) {
    for (const [nom, ok, detail] of verifs) console.log(`${ok ? '✓' : '✗'} ${nom}${ok ? '' : ' — ' + detail}`);
    console.error(e);
  } finally {
    try { process.kill(-serveur.pid); } catch { /* déjà arrêté */ }
    process.exit(code);
  }
})();
