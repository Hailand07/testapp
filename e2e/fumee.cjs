// Test de bout en bout : construit le site, l'ouvre dans Chromium et vérifie l'Atelier et l'ambiance.
// Usage : npm run test:e2e   (les captures sont écrites dans e2e/captures/)
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const { chromium, devices } = require('playwright');

const PORT = 4173;
const racine = path.join(__dirname, '..');
const dossier = path.join(__dirname, 'captures');

(async () => {
  const serveur = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], { cwd: racine, stdio: 'ignore', detached: true });
  let code = 1;
  const verifs = [];
  const verifier = (nom, ok, detail = '') => verifs.push([nom, !!ok, detail]);
  try {
    const url = `http://localhost:${PORT}/atelier.html`;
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
    verifier('la scène d’exemple est chargée (8 formes)', (await nbFormes()) === 8, String(await nbFormes()));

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
    verifier('le bouton Cube ajoute un cube et le choisit', (await nbFormes()) === 9 && (await choisie())?.type === 'cube');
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

    // 11. Le Marcheur, sur la scène d'exemple (pyramide à 41° au centre, trou de 2 m en z = 7)
    await A(() => window.__axiome.exemple());
    await page.keyboard.press('m');
    await page.waitForTimeout(300);
    verifier('M passe en mode Marcheur (bandeau de la loi)', await page.isVisible('#loi'));
    const corps = () => A(() => { const c = window.__axiome.marcheur.corps; return { etat: c.etat, x: c.position.x, y: c.position.y, z: c.position.z, auSol: c.auSol, devant: c.penteDevant }; });
    const placer = (x, y, z) => page.evaluate(([x, y, z]) => { const c = window.__axiome.marcheur.corps; c.position.set(x, y, z); c.vitesse.set(0, 0, 0); c.auSol = false; }, [x, y, z]);
    const attendre = async (test, ms = 8000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if (test(await corps())) return true; await page.waitForTimeout(100); } return false; };
    const m0 = await corps();
    await page.keyboard.down('KeyD');
    await page.waitForTimeout(900);
    await page.keyboard.up('KeyD');
    const m1 = await corps();
    verifier('il marche au clavier', Math.hypot(m1.x - m0.x, m1.z - m0.z) > 0.3, `${m0.x.toFixed(2)},${m0.z.toFixed(2)} → ${m1.x.toFixed(2)},${m1.z.toFixed(2)}`);
    // Le narrateur : à l'arrêt, P et N apparaissent puis s'estompent ; le bandeau se tait.
    const etiquettes = () => A(() => [...document.querySelectorAll('.etiquette')].filter((e) => !e.hidden && +e.style.opacity > 0.05).map((e) => e.textContent.split(' ')[0]).sort().join(''));
    const t0 = Date.now();
    let vuPN = false;
    while (Date.now() - t0 < 6000 && !vuPN) { vuPN = (await etiquettes()) === 'NP'; await page.waitForTimeout(100); }
    verifier('immobile : P et N apparaissent', vuPN, await etiquettes());
    let estompe = false;
    while (Date.now() - t0 < 20000 && !estompe) { estompe = (await etiquettes()) === '' && (await A(() => document.getElementById('loi').classList.contains('muet'))); await page.waitForTimeout(200); }
    verifier('puis s’estompent, et le bandeau se tait', estompe);

    // Contre la pyramide : il pousse sans monter. On le place devant la face sud, et on avance vers elle.
    await placer(0, 0.5, 2.6);
    await attendre((c) => c.auSol);
    await A(() => window.__axiome.camera.position.set(0, 3, 9));
    await page.keyboard.down('KeyW');
    const bute = await attendre((c) => c.etat === 'bloque', 6000);
    const loiBute = await page.textContent('#loi');
    await page.keyboard.up('KeyW');
    const mb = await corps();
    verifier('il bute sur la pyramide (41° > 31°)', bute && mb.y < 0.1 && Math.abs(mb.devant - 41.2) < 1, `${mb.etat} y=${mb.y.toFixed(2)} pente=${mb.devant.toFixed(1)}`);
    verifier('le bandeau donne la loi de la pente', loiBute.includes('Trop raide') && loiBute.includes('μ = 0,6'), loiBute);
    // Posé sur la face, il glisse jusqu'en bas.
    await placer(0, 1.2, 0.8);
    const glisse = await attendre((c) => c.etat === 'glisse', 6000);
    const enBas = await attendre((c) => c.auSol && c.y < 0.02, 10000);
    verifier('posé sur la pyramide, il glisse jusqu’en bas', glisse && enBas);
    // Au-dessus du trou : il tombe au fond, à −2 m.
    await placer(0, 0.3, 7);
    const fond = await attendre((c) => c.auSol && Math.abs(c.y + 2) < 0.02, 6000);
    verifier('il tombe au fond du trou (−2 m)', fond, (await corps()).y.toFixed(2));
    await page.screenshot({ path: path.join(dossier, 'marcheur.png') });
    // Étape 4 : voir l'invisible.
    verifier('les outils du Marcheur remplacent ceux de l’Atelier', (await page.isVisible('#t-pause')) && !(await page.isVisible('[data-mode="rotate"]')));
    await placer(0, 1.2, 0.8);
    await attendre((c) => c.etat === 'glisse', 6000);
    const textes = await A(() => [...document.querySelectorAll('.etiquette')].filter((e) => !e.hidden).map((e) => e.textContent));
    verifier('les forces sont étiquetées (P, N, f)', ['P = 589 N', 'N = ', 'f = '].every((t) => textes.some((x) => x.startsWith(t))), textes.join(' / '));
    verifier('en glissant, le bandeau donne la loi de la glissade', (await page.textContent('#loi-mesures')).includes('a = g (sin θ − μ cos θ)'));
    await page.keyboard.press('KeyP');
    const g0 = await corps();
    await page.waitForTimeout(600);
    const g1 = await corps();
    verifier('Pause arrête le temps', Math.abs(g1.y - g0.y) < 1e-6 && (await page.textContent('#loi-temps')).startsWith('Pause'));
    await page.keyboard.press('KeyP');
    await page.waitForTimeout(500);
    const r0 = await corps();
    await page.keyboard.down('KeyB');
    await page.waitForTimeout(500);
    await page.keyboard.up('KeyB');
    const r1 = await corps();
    verifier('Retour remonte le temps (il remonte la pente)', r1.y > r0.y + 0.02, `${r0.y.toFixed(2)} → ${r1.y.toFixed(2)}`);
    await page.click('#v-courbes');
    verifier('Courbes affiche v(t) et h(t)', await page.isVisible('#courbes'));
    await page.click('#v-courbes');

    // Étape 5 : le Laboratoire des lois.
    await page.keyboard.press('KeyR');
    await page.waitForTimeout(400);
    await page.click('#b-lois');
    verifier('le bouton Lois ouvre le panneau', await page.isVisible('#lois-ajout'));
    await page.click('#lois-ajout [data-sorte="pesanteur"]');
    await page.waitForTimeout(400);
    const gBulle = await A(() => window.__axiome.marcheur.corps.g);
    verifier('une bulle « Lune » posée sur lui : g = 1,62 m/s²', Math.abs(gBulle - 1.62) < 1e-9, String(gBulle));
    verifier('le narrateur annonce la nouvelle pesanteur', (await page.textContent('#loi-titre')).includes('1,62'), await page.textContent('#loi-titre'));
    verifier('la bulle porte son équation dans l’espace', await A(() => [...document.querySelectorAll('.etiquette-loi')].some((e) => !e.hidden && e.textContent.includes('Lune · g = 1,62'))));
    await page.click('#lois-liste [data-act="portee"][data-portee="univers"]');
    await page.click('#lois-parallele button:has-text("Jupiter")');
    await page.waitForTimeout(300);
    verifier('univers parallèle : un double sur Jupiter', await A(() => Math.abs(window.__axiome.laboratoire.fantome?.corps.g - 24.79) < 1e-9));
    await page.keyboard.press('Space');
    let hauts = { m: 0, f: 0 };
    for (let i = 0; i < 25; i++) {
      await page.waitForTimeout(100);
      const h = await A(() => [window.__axiome.marcheur.corps.position.y, window.__axiome.laboratoire.fantome.corps.position.y]);
      hauts = { m: Math.max(hauts.m, h[0]), f: Math.max(hauts.f, h[1]) };
    }
    verifier('même saut : bien plus haut sur la Lune que sur Jupiter', hauts.m > 2.5 && hauts.f < 0.6, JSON.stringify(hauts));
    await page.click('#lois-ajout [data-sorte="libre"]');
    await page.fill('#lois-liste [data-formule="ay"]', 'masse * 2');
    verifier('une loi écrite fausse est refusée, avec la raison', (await page.textContent('#lois-liste [data-message]')).includes('Variable inconnue'));
    await page.click('#lois-liste [data-act="retirer"]');
    await page.keyboard.press('KeyK');
    await page.waitForTimeout(250);
    verifier('K lance une bille (et son double)', await A(() => window.__axiome.laboratoire.billes.length === 1 && window.__axiome.laboratoire.paralleles.length === 1));
    await page.waitForTimeout(400);
    verifier('les lois sont gardées en mémoire', await A(() => JSON.parse(localStorage.getItem('axiome.lois.v1')).length === 1));
    await page.screenshot({ path: path.join(dossier, 'lois.png') });
    await page.click('#lois-parallele button:has-text("Aucun")');
    await page.click('#lois-liste [data-act="retirer"]');
    await page.click('#effacer-billes');
    await page.waitForTimeout(200);
    verifier('sans loi, la Terre revient (g = 9,81)', await A(() => window.__axiome.marcheur.corps.g === 9.81 && !window.__axiome.laboratoire.fantome));
    await page.click('#lois-fermer');

    // R : retour au départ.
    await page.keyboard.press('KeyR');
    await page.waitForTimeout(300);
    verifier('R le ramène au départ', (await corps()).y > -0.01);
    await page.keyboard.press('Escape');
    await page.waitForTimeout(100);
    verifier('Échap revient à l’Atelier', !(await page.isVisible('#loi')));

    // Étape 6 : Bâtir.
    await A(() => {
      const a = window.__axiome;
      a.exemple();
      const v = a.vue;
      v.controles.target.set(-8, 0.8, 6);
      v.camera.position.set(-6, 4.5, 13);
      v.camera.lookAt(-8, 0.8, 6);
      v.controles.update();
    });
    await page.waitForTimeout(400);
    const pont = () => A(() => { const a = window.__axiome; const f = a.atelier.formes.find((x) => x.type === 'pont'); return { id: f.id, b: a.chantier.bilan(f.id) }; });
    let p0 = await pont();
    verifier('le pont de l’exemple tient sous son poids propre', p0.b && p0.b.stable && p0.b.tauxMax < 0.5, JSON.stringify(p0.b));
    await placer(-8, 0.6, 6);
    await page.waitForTimeout(1500);
    p0 = await pont();
    verifier('le Marcheur traverse le ravin sur le pont, qui porte son poids', (await corps()).y > -0.1 && p0.b.marcheur > 500, `${(await corps()).y.toFixed(2)} · ${p0.b.marcheur}`);
    verifier('le pont renvoie toute sa charge aux appuis (ΣR = ΣP)', Math.abs(p0.b.reactions - (p0.b.poidsPropre + p0.b.marcheur)) < 1, `${p0.b.reactions} / ${p0.b.poidsPropre + p0.b.marcheur}`);
    await A(() => window.__axiome.atelier.selectionner(window.__axiome.atelier.formes.find((x) => x.type === 'pont').id));
    await page.waitForTimeout(400);
    verifier('la fiche du pont donne son bilan (charges, appuis, barre la plus chargée)', (await page.textContent('#i-structure')).includes('ΣR') && (await page.isVisible('#i-materiau')));
    // Couper une barre d'un clic.
    await page.click('#i-couper');
    const ecranBarre = await A(() => {
      const a = window.__axiome;
      const f = a.atelier.formes.find((x) => x.type === 'pont');
      const r = document.getElementById('toile').getBoundingClientRect();
      // Une diagonale du milieu : sa jumelle, de l'autre côté, reprendra son effort.
      const st = a.chantier.structures.get(f.id);
      const i = st.t.barres.map((b, k) => (b.role === 'diagonale' ? k : -1)).filter((k) => k >= 0)[5];
      const b = st.t.barres[i];
      const m = st.positions[b.a].map((v, c) => (v + st.positions[b.b][c]) / 2);
      const p = new a.camera.position.constructor(...m).project(a.camera);
      const px = ((p.x + 1) / 2) * r.width; const py = ((1 - p.y) / 2) * r.height;
      return a.chantier.barreSous(f.id, px, py, a.camera, r.width, r.height) === i ? { x: r.left + px, y: r.top + py } : null;
    });
    if (ecranBarre) await page.mouse.click(ecranBarre.x, ecranBarre.y);
    await page.waitForTimeout(300);
    p0 = await pont();
    verifier('« Couper une barre » : un clic retire la barre, la structure redondante tient', p0.b.ruptures === 1 && p0.b.stable && (await A(() => !!window.__axiome.atelier.selectionnee)), JSON.stringify({ ecranBarre, r: p0.b.ruptures }));
    await page.click('#i-couper');
    await page.click('#i-reparer');
    await page.waitForTimeout(200);
    verifier('« Réparer » rend le pont intact', (await pont()).b.ruptures === 0);
    await page.selectOption('#i-materiau', 'balsa');
    await page.fill('#i-d-section', '1');
    await page.press('#i-d-section', 'Enter');
    await placer(-8, 0.6, 6);
    const effondre = await (async () => { for (let i = 0; i < 40; i++) { await page.waitForTimeout(100); const b = (await pont()).b; if (b?.effondree) return b; } return null; })();
    verifier('en balsa (1 cm), le pont casse sous le Marcheur puis s’effondre', effondre && effondre.ruptures >= 1, JSON.stringify(effondre));
    await page.waitForTimeout(1500);
    verifier('le Marcheur tombe dans le ravin', (await corps()).y < -1, (await corps()).y.toFixed(2));
    await page.screenshot({ path: path.join(dossier, 'batir.png') });
    await A(() => window.__axiome.exemple());
    await page.waitForTimeout(200);

    // Étape 7 : expériences, défis, partage.
    // Le navigateur de test est plus lent que le temps réel : on attend le temps de la simulation.
    const attendreT = async (t, ms = 40000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if ((await A(() => window.__axiome.banc.courant?.t ?? 0)) >= t) return true; await page.waitForTimeout(100); } return false; };
    const attendreEtat = async (etat, ms = 40000) => { const t0 = Date.now(); while (Date.now() - t0 < ms) { if ((await page.getAttribute('#exp-etat', 'data-etat')) === etat) return true; await page.waitForTimeout(150); } return false; };
    await page.click('#b-experiences');
    verifier('le bouton Expériences ouvre le panneau (9 expériences, 2 défis)', (await page.isVisible('#exp-liste')) && (await page.locator('[data-exp]').count()) === 9 && (await page.locator('[data-defi]').count()) === 2);
    await page.click('[data-exp="newton"]');
    verifier('canon de Newton : la scène et ses lois sont posées', await A(() => window.__axiome.atelier.formes.length === 1 && window.__axiome.laboratoire.recueil.lois.length === 2));
    await attendreT(8.5);
    const orbite = await A(() => {
      const a = window.__axiome;
      const c = a.atelier.centreDe(a.atelier.formes[0].id);
      return { n: a.laboratoire.billes.length, r: a.laboratoire.billes[2]?.position.distanceTo(c) ?? 0 };
    });
    verifier('canon de Newton : le 3e boulet est en orbite (r ≈ 3,35 m)', orbite.n >= 3 && Math.abs(orbite.r - 3.35) < 0.35, JSON.stringify(orbite));
    verifier('le narrateur raconte l’expérience hors du mode Marcheur', (await page.isVisible('#loi')) && (await page.textContent('#loi-titre')).includes('sans fin'), await page.textContent('#loi-titre'));
    await page.screenshot({ path: path.join(dossier, 'newton.png') });
    // Le narrateur ne cache pas la vue : pas de carte, et le texte se replie après le temps de lire (le titre reste).
    const sansCarte = await A(() => { const s = getComputedStyle(document.getElementById('loi')); return s.backgroundColor === 'rgba(0, 0, 0, 0)' && s.borderTopWidth === '0px'; });
    let replie = false;
    const tr = Date.now();
    while (Date.now() - tr < 15000 && !replie) { replie = await A(() => { const l = document.getElementById('loi'); return !l.hidden && l.classList.contains('replie') && document.getElementById('loi-titre').textContent !== '' && document.getElementById('loi-texte').getBoundingClientRect().height < 1; }); await page.waitForTimeout(200); }
    verifier('narrateur en sous-titre : pas de carte, le texte se replie et le titre reste', sansCarte && replie, JSON.stringify({ sansCarte, replie }));
    await page.screenshot({ path: path.join(dossier, 'narrateur-replie.png') });
    await page.click('[data-exp="ponts"]');
    await attendreT(5);
    const ponts = await A(() => {
      const a = window.__axiome;
      const p = (nom) => a.chantier.bilan(a.atelier.formes.find((f) => f.nom === nom).id);
      return { balsa: p('Pont en balsa')?.effondree, acier: p('Pont en acier')?.effondree, chargeAcier: p('Pont en acier')?.charge };
    });
    verifier('même pont : le balsa s’effondre sous 2 kN, l’acier tient', ponts.balsa === true && ponts.acier === false && ponts.chargeAcier === 2000, JSON.stringify(ponts));
    await page.screenshot({ path: path.join(dossier, 'ponts.png') });

    // Étape 8 : au-delà (champs, fluide, ondes, description en français).
    await page.click('[data-exp="cyclotron"]');
    await attendreT(0.6);
    const cyc0 = await A(() => window.__axiome.laboratoire.billes.map((b) => b.position.toArray()));
    await attendreT(0.5 + Math.PI / 2);
    const cycMi = await A(() => window.__axiome.laboratoire.billes.map((b) => b.position.z));
    verifier('cyclotron : à mi-tour, les trois billes sont sur trois cercles (z ≈ 2, 4, 6 m)', cycMi.length === 3 && [2, 4, 6].every((z, i) => Math.abs(cycMi[i] - z) < 0.35), JSON.stringify(cycMi));
    // Règle d'AXIOME : toutes les forces d'un corps se voient pendant qu'elles agissent (ici : la force magnétique seule, g = 0).
    const fCyc = await A(() => ({
      noms: [...new Set(window.__axiome.laboratoire.forces.liste().filter((f) => f.alpha > 0.5).map((f) => f.nom))],
      dom: [...document.querySelectorAll('#etiquettes .etiquette:not([hidden])')].map((e) => e.textContent),
    }));
    const aussi = (noms, debut) => noms.some((n) => n.startsWith(debut));
    verifier('forces visibles : chaque bille du cyclotron montre F = q v × B, sa vitesse v et son accélération a (pas de poids : g = 0)', fCyc.noms.includes('F = q v × B') && aussi(fCyc.noms, 'v = ') && aussi(fCyc.noms, 'a = ') && !fCyc.noms.includes('P = m g') && fCyc.dom.includes('F = q v × B'), JSON.stringify(fCyc));
    await attendreT(0.5 + Math.PI + 0.02);
    const cyc1 = await A(() => window.__axiome.laboratoire.billes.map((b) => b.position.toArray()));
    // Même tempo : divisée par sa vitesse, la position de chaque bille est la même (même angle sur son cercle) ;
    // et presque au départ (le navigateur de test avance par images de ~0,1 s : on tolère 0,25 s de retard).
    const rel = cyc1.map((p, i) => [p[0] / [2, 4, 6][i], p[2] / [2, 4, 6][i]]);
    const memeTempo = rel.length === 3 && rel.every((r) => Math.hypot(r[0] - rel[0][0], r[1] - rel[0][1]) < 0.03);
    verifier('cyclotron : au bout d’un tour, toutes reviennent au départ, au même tempo', memeTempo && cyc1.every((p) => Math.abs(p[1] - 1.5) < 0.05) && rel.every((r) => Math.hypot(r[0], r[1]) < 0.25), JSON.stringify(cyc1.map((p) => p.map((x) => +x.toFixed(2)))) + JSON.stringify(cyc0.length));
    await page.screenshot({ path: path.join(dossier, 'cyclotron.png') });
    await page.click('[data-exp="archimede"]');
    // Les forces se montrent pendant que les billes s'enfoncent (après, au repos, elles s'estomperont).
    const vusArch = new Set();
    for (let i = 0; i < 40; i++) {
      for (const n of await A(() => window.__axiome.laboratoire.forces.liste().filter((f) => f.alpha > 0.5).map((f) => f.nom))) vusArch.add(n);
      if ((await A(() => window.__axiome.banc.courant?.t ?? 0)) > 6) break;
      await page.waitForTimeout(150);
    }
    await attendreT(6);
    const arch = await A(() => window.__axiome.laboratoire.billes.map((b) => +b.position.y.toFixed(2)));
    verifier('Archimède : l’acier coule dans l’eau et l’huile, flotte sur le mercure', arch.length === 3 && arch[0] < -2.5 && arch[1] < -2.5 && arch[2] > -1.2, JSON.stringify(arch));
    const fArch = [...vusArch];
    verifier('forces visibles : dans les bassins, le poids, la poussée d’Archimède et la réaction du fond', ['P = m g', 'Π Archimède', 'N'].every((n) => fArch.includes(n)), JSON.stringify(fArch));
    await page.screenshot({ path: path.join(dossier, 'archimede-forces.png') });
    await page.click('[data-exp="young"]');
    await attendreT(3.5);
    verifier('interférences : la surface de l’onde est tracée et le narrateur explique', (await page.textContent('#loi-titre')).includes('s’efface'), await page.textContent('#loi-titre'));
    await page.screenshot({ path: path.join(dossier, 'young.png') });
    await page.click('#exp-arreter');
    // Une bille qui tombe puis se pose : ses forces se montrent, puis, au repos, s'estompent (comme pour le Marcheur).
    await A(() => { const l = window.__axiome.laboratoire; l.effacerBilles(); const p = window.__axiome.camera.position.clone().set(30, 2, 30); l.lancer(p, p.clone().set(0, 0, 0)); });
    const vusChute = new Set();
    let enChute = [];
    let calme = false;
    const tb = Date.now();
    while (Date.now() - tb < 30000 && !calme) {
      const l = await A(() => window.__axiome.laboratoire.forces.liste().filter((f) => f.alpha > 0.3).map((f) => f.nom));
      for (const n of l) vusChute.add(n);
      enChute = [...vusChute];
      calme = enChute.length > 0 && l.length === 0 && (await A(() => window.__axiome.laboratoire.billes[0]?.contact));
      await page.waitForTimeout(200);
    }
    verifier('une bille qui tombe montre P, v et a ; posée, ses flèches s’estompent après un moment', ['P = m g'].every((n) => enChute.includes(n)) && aussi(enChute, 'v = ') && aussi(enChute, 'a = ') && calme, JSON.stringify({ enChute, calme }));
    await A(() => window.__axiome.laboratoire.effacerBilles());
    await page.fill('#decrire-texte', 'Un ravin de 6 m avec un pont en balsa, et la pesanteur de la Lune. Une licorne.');
    await page.click('#decrire-construire');
    const decrit = await A(() => ({ formes: window.__axiome.atelier.formes.map((f) => f.type + (f.materiau ? ':' + f.materiau : '')), lois: window.__axiome.laboratoire.recueil.lois.map((l) => l.sorte + ':' + (l.valeurs.g ?? '')) }));
    verifier('décrire en français : un ravin, un pont en balsa, la Lune', JSON.stringify(decrit) === JSON.stringify({ formes: ['trou', 'pont:balsa'], lois: ['pesanteur:1.62'] }), JSON.stringify(decrit));
    verifier('décrire : ce qui est compris est listé, l’incompris est dit', (await page.textContent('#decrire-lu')).includes('Pont en balsa') && (await page.textContent('#decrire-lu')).includes('licorne'));
    await page.waitForTimeout(800);
    const pontLu = await A(() => { const a = window.__axiome; return a.chantier.bilan(a.atelier.formes.find((f) => f.type === 'pont').id); });
    verifier('décrire : le pont décrit se calcule (sous la pesanteur lunaire)', pontLu && pontLu.stable, JSON.stringify(pontLu && pontLu.stable));
    await page.screenshot({ path: path.join(dossier, 'decrire.png') });

    await page.click('[data-defi="trou"]');
    await page.click('#exp-essayer');
    await attendreT(4.5);
    verifier('défi du trou : sans loi, la bille ne tombe pas dedans', (await page.getAttribute('#exp-etat', 'data-etat')) === 'en-cours', await page.textContent('#exp-etat'));
    await A(() => {
      const a = window.__axiome;
      a.laboratoire.recueil.remplacer([{ id: 'lune', sorte: 'pesanteur', portee: { type: 'univers' }, valeurs: { g: 1.62 }, active: true }]);
      a.lois.rafraichir();
    });
    await page.click('#exp-essayer');
    verifier('défi du trou : avec la Lune pour seule loi, réussi', (await attendreEtat('reussi')) && (await A(() => window.__axiome.banc.records.trou?.reussi)) === true, await page.textContent('#exp-etat'));
    verifier('la réussite est inscrite sur la carte du défi', (await page.textContent('#exp-defis')).includes('Réussi'));

    await page.click('[data-defi="pont"]');
    await page.click('#exp-essayer');
    await page.waitForTimeout(400);
    verifier('défi du pont : « Traverser » passe en mode Marcheur, au bout du ravin', await A(() => window.__axiome.marcheur.corps.position.x < -6 && document.body.classList.contains('jeu')));
    await A(() => { const c = window.__axiome.marcheur.corps; c.position.set(0, 0.6, 0); c.vitesse.set(0, 0, 0); c.auSol = false; });
    await page.waitForTimeout(1500);
    const porte = await A(() => { const a = window.__axiome; return a.chantier.bilan(a.atelier.formes.find((f) => f.type === 'pont').id); });
    verifier('défi du pont : le pont porte le Marcheur', porte && porte.marcheur > 500 && !porte.effondree, JSON.stringify(porte && { m: porte.marcheur, e: porte.effondree }));
    await A(() => { const c = window.__axiome.marcheur.corps; c.position.set(6.2, 0.2, 0); c.vitesse.set(0, 0, 0); });
    await attendreEtat('reussi', 8000);
    verifier('défi du pont : traversé, le score compte les barres', (await A(() => window.__axiome.banc.records.pont?.meilleur)) === 96, String(await A(() => window.__axiome.banc.records.pont?.meilleur)));
    await page.keyboard.press('Escape');

    await page.click('#partage-creer');
    const lien = await page.inputValue('#partage-lien');
    verifier('partager : un lien contient la scène', lien.includes('#s=') && lien.length < 6000, String(lien.length));
    await page.click('#partage-revenir');
    verifier('revenir à sa scène après les expériences', (await nbFormes()) === 8, String(await nbFormes()));
    await page.fill('#partage-lien', lien);
    await page.click('#partage-ouvrir');
    verifier('ouvrir un lien partagé rend la scène du défi', (await nbFormes()) === 2 && (await page.textContent('#partage-avis')).includes('ouverte'));
    const autre = await nav.newPage();
    await autre.goto(lien.replace(/^[^#]*/, url));
    await autre.waitForTimeout(1200);
    verifier('un lien ouvert dans une page neuve charge la scène, puis s’efface de l’adresse', (await autre.evaluate(() => window.__axiome.atelier.formes.length)) === 2 && !(await autre.evaluate(() => location.hash)), await autre.evaluate(() => location.href));
    await autre.close();
    await page.click('#exp-fermer');
    await A(() => { window.__axiome.exemple(); window.__axiome.laboratoire.recueil.remplacer([]); window.__axiome.lois.rafraichir(); });
    await page.waitForTimeout(200);

    verifier('aucune erreur dans la page', erreurs.length === 0, erreurs.join(' | '));

    // 12. Sur téléphone tenu en hauteur : on invite à le tourner
    const telH = await nav.newContext({ ...devices['iPhone 13'] });
    const pageH = await telH.newPage();
    await pageH.goto(url);
    await pageH.waitForTimeout(800);
    verifier('téléphone en hauteur : invitation à tourner', await pageH.isVisible('#tourner'));
    await pageH.tap('#rester-portrait');
    verifier('téléphone en hauteur : on peut rester ainsi', !(await pageH.isVisible('#tourner')));
    await telH.close();

    // 13. Sur téléphone en paysage (format conseillé)
    const tel = await nav.newContext({ ...devices['iPhone 13 landscape'] });
    const mob = await tel.newPage();
    const erreursMob = [];
    mob.on('pageerror', (e) => erreursMob.push(e.message));
    await mob.goto(url);
    await mob.waitForTimeout(1500);
    await mob.evaluate(() => window.__axiome.exemple());
    verifier('paysage : commandes tactiles activées', (await mob.evaluate(() => document.body.className)).includes('tactile'));
    const vp = mob.viewportSize();
    const barre = await mob.locator('#formes').boundingBox();
    verifier('paysage : pas d’invitation à tourner', !(await mob.isVisible('#tourner')));
    verifier('paysage : barre des formes à gauche', barre && barre.x < 40 && barre.width < 90, JSON.stringify(barre));
    await mob.tap('#toile', { position: { x: vp.width / 2, y: vp.height * 0.55 } });
    await mob.waitForTimeout(300);
    verifier('paysage : toucher la pyramide la choisit', (await mob.evaluate(() => window.__axiome.atelier.selectionnee?.type)) === 'pyramide');
    await mob.tap('#bouton-heure');
    verifier('paysage : le bouton Heure ouvre le panneau', await mob.isVisible('#r-heure'));
    await mob.tap('#bouton-heure');
    await mob.tap('#marcher');
    await mob.waitForTimeout(300);
    verifier('paysage : manette et bouton Sauter visibles', (await mob.isVisible('#manette')) && (await mob.isVisible('#sauter')));
    const mb0 = await mob.evaluate(() => window.__axiome.marcheur.corps.position.toArray());
    const zone = await mob.locator('#manette').boundingBox();
    await mob.mouse.move(zone.x + zone.width / 2, zone.y + zone.height / 2);
    await mob.mouse.down();
    await mob.mouse.move(zone.x + zone.width / 2, zone.y + zone.height / 2 - 40, { steps: 4 });
    await mob.waitForTimeout(900);
    await mob.mouse.up();
    const mb1 = await mob.evaluate(() => window.__axiome.marcheur.corps.position.toArray());
    verifier('paysage : la manette fait marcher', Math.hypot(mb1[0] - mb0[0], mb1[2] - mb0[2]) > 0.3);
    await mob.waitForTimeout(400);
    await mob.tap('#sauter');
    await mob.waitForTimeout(120);
    // Deux pouces indépendants : la manette tenue à gauche, un autre doigt tourne la vue à droite.
    const deuxPouces = await mob.evaluate(async () => {
      const a = window.__axiome;
      const ev = (cible, type, id, x, y) => cible.dispatchEvent(new PointerEvent(type, { pointerId: id, pointerType: 'touch', clientX: x, clientY: y, bubbles: true, isPrimary: id === 11 }));
      const zone = document.getElementById('zone-manette');
      const toile = document.getElementById('toile');
      const w = innerWidth, h = innerHeight;
      ev(zone, 'pointerdown', 11, w * 0.2, h * 0.7);
      ev(zone, 'pointermove', 11, w * 0.2, h * 0.7 - 40);
      const cam0 = a.camera.position.clone().sub(a.vue?.controles?.target ?? a.camera.position);
      const az0 = Math.atan2(a.camera.position.x - a.marcheur.corps.position.x, a.camera.position.z - a.marcheur.corps.position.z);
      ev(toile, 'pointerdown', 12, w * 0.75, h * 0.5);
      for (let i = 1; i <= 6; i++) ev(toile, 'pointermove', 12, w * 0.75 + i * 20, h * 0.5);
      const az1 = Math.atan2(a.camera.position.x - a.marcheur.corps.position.x, a.camera.position.z - a.marcheur.corps.position.z);
      const manette = { ...a.commandes.manette };
      ev(toile, 'pointerup', 12, w * 0.75 + 120, h * 0.5);
      ev(zone, 'pointerup', 11, w * 0.2, h * 0.7 - 40);
      void cam0;
      return { tourne: Math.abs(az1 - az0), avance: manette.av };
    });
    verifier('paysage : la manette et la vue sont indépendantes', deuxPouces.tourne > 0.05 && deuxPouces.avance > 0.3, JSON.stringify(deuxPouces));
    verifier('paysage : maître du temps et forces au doigt', (await mob.isVisible('#t-pause')) && (await mob.isVisible('#v-forces')));
    verifier('paysage : Sauter le fait sauter', (await mob.evaluate(() => window.__axiome.marcheur.corps.etat)) === 'air');
    await mob.screenshot({ path: path.join(dossier, 'telephone.png') });
    await mob.tap('#b-lois');
    verifier('paysage : le panneau des lois s’ouvre au doigt, Sauter s’efface', (await mob.isVisible('#lois-ajout')) && !(await mob.isVisible('#sauter')));
    await mob.tap('#lois-ajout [data-sorte="vent"]');
    verifier('paysage : on pose une loi au doigt', (await mob.evaluate(() => window.__axiome.laboratoire.recueil.lois.length)) === 1);
    await mob.screenshot({ path: path.join(dossier, 'telephone-lois.png') });
    await mob.tap('#lois-liste [data-act="retirer"]');
    await mob.tap('#lois-fermer');
    verifier('paysage : fermer le panneau rend Sauter', await mob.isVisible('#sauter'));
    await mob.tap('#marcher');
    await mob.waitForTimeout(200);
    await mob.tap('#formes [data-ajout="tour"]');
    await mob.waitForTimeout(400);
    verifier('paysage : on pose une tour au doigt, sa fiche donne ses efforts', (await mob.isVisible('#i-structure')) && (await mob.textContent('#i-structure')).includes('ΣR'));
    await mob.tap('#b-experiences');
    verifier('paysage : le panneau des expériences s’ouvre au doigt', await mob.isVisible('[data-exp="galilee"]'));
    await mob.tap('[data-exp="galilee"]');
    await mob.waitForTimeout(2200);
    verifier('paysage : plan incliné lancé, le narrateur raconte', (await mob.isVisible('#loi')) && (await mob.evaluate(() => window.__axiome.laboratoire.billes.length)) === 1);
    await mob.screenshot({ path: path.join(dossier, 'telephone-experiences.png') });
    await mob.tap('[data-phrase^="Une tour"]');
    await mob.waitForTimeout(400);
    verifier('paysage : une phrase d’exemple construit la scène au doigt', (await mob.evaluate(() => window.__axiome.atelier.formes.map((f) => f.type).join(','))) === 'tour,escalier' && (await mob.evaluate(() => window.__axiome.laboratoire.recueil.lois.length)) === 1, await mob.evaluate(() => window.__axiome.atelier.formes.map((f) => f.type).join(',')));
    await mob.screenshot({ path: path.join(dossier, 'telephone-decrire.png') });
    await mob.tap('[data-defi="trou"]');
    await mob.tap('#exp-essayer');
    verifier('paysage : « Tirer » dégage la vue (panneau fermé)', !(await mob.isVisible('#exp-liste')) && (await mob.evaluate(() => window.__axiome.laboratoire.billes.length)) === 1);
    await mob.tap('#b-experiences');
    await mob.tap('#partage-revenir');
    await mob.tap('#exp-fermer');
    verifier('paysage : aucune erreur', erreursMob.length === 0, erreursMob.join(' | '));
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
