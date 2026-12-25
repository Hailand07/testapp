// Bout en bout de l'univers : ordinateur et iPhone en paysage, avec de vrais gestes. Suppose le site construit (dist/).
const { spawn } = require('node:child_process');
const path = require('node:path');
const fs = require('node:fs');
const { chromium, devices } = require('playwright');

const PORT = Number(process.env.PORT ?? 4174);
const racine = path.join(__dirname, '..');
const dossier = path.join(__dirname, 'captures');
const verifs = [];
const debut = Date.now();
// Chaque résultat s'écrit dès qu'il est connu, avec son heure : un déroulé qui s'arrête dit où.
const verifier = (nom, ok, detail = '') => { verifs.push([nom, !!ok, detail]); console.log(`${ok ? '✓' : '✗'} ${((Date.now() - debut) / 1000).toFixed(0).padStart(3)} s  ${nom}${detail ? ` (${detail})` : ''}`); };
// « node e2e/univers.cjs sol » ne joue qu'un déroulé ; sans rien, tous.
const choix = process.argv.slice(2);
const erreurs = [];

async function ouvrir(nav, options) {
  const page = await (await nav.newContext(options)).newPage();
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  await page.goto(`http://localhost:${PORT}/`);
  await page.waitForFunction(() => window.__univers?.dessin.projetes.length > 0);
  await page.waitForTimeout(400);
  return page;
}
const attendre = (page, f, arg) => page.waitForFunction(f, arg, { timeout: 45000 }).then(() => true, () => false);
const ou = (page, id) => page.evaluate((i) => { const p = window.__univers.dessin.projetes.find((x) => x.id === i); return { x: p.x, y: p.y }; }, id);
const valeur = (page, id) => page.textContent(`#effets [data-id=${id}] b`);

const ECRAN = { viewport: { width: 1280, height: 760 } };
/** Sur Terre, à dix heures du matin, temps arrêté, pluie et rivières arrivées. */
async function surTerre(nav, ecran = ECRAN) {
  const page = await ouvrir(nav, ecran);
  const A = (f) => page.evaluate(f);
  const venu = (f) => page.waitForFunction(f, null, { timeout: 40000 }).then(() => true, () => false);
  const lieu = () => A(() => { const l = window.__univers.vue.lieu; return [l.latitude, l.longitude]; });
  await page.keyboard.press('p');
  await A(() => { const { u, vue } = window.__univers; vue.foyer = 'terre'; vue.D = 2.2e7; for (let i = 0; i < 300 && Math.abs(u.heureSolaire(vue.lieu) - 10) > 0.3; i++) u.avancer(600); });
  await venu(() => window.__univers.dessin.terrain.rubans.mailles > 100);
  return { page, A, venu, lieu };
}
const angle = (a, b) => Math.hypot(a[0] - b[0], (a[1] - b[1]) * Math.cos(a[0]));

async function lois(nav) {
  const page = await ouvrir(nav, ECRAN);
  const A = (f) => page.evaluate(f);
  await page.keyboard.press('p');
  verifier('P arrête le temps', await A(() => window.__univers.etat().pause));
  verifier('un seul bouton permanent : revenir dans son corps', await A(() => [...document.querySelectorAll('button')].every((b) => b.id === 'b-quitter' || !b.checkVisibility({ visibilityProperty: true }))));

  const t = await ou(page, 'terre');
  await page.mouse.click(t.x, t.y);
  verifier('un clic sur la Terre montre sa force et sa vitesse', await attendre(page, () => ['F = ', 'v = '].every((x) => document.getElementById('noms').textContent.includes(x))));
  await page.screenshot({ path: path.join(dossier, 'univers-forces.png') });

  // L'œil des lois : changer la masse du Soleil en glissant le nombre
  const s = await ou(page, 'soleil');
  await page.mouse.click(s.x, s.y, { button: 'right' });
  await page.waitForSelector('[data-cle=m_soleil]');
  await page.waitForTimeout(500);
  const avant = await valeur(page, 'annee');
  const b = await page.locator('[data-cle=m_soleil]').first().boundingBox();
  await page.mouse.move(b.x + 20, b.y + 12);
  await page.mouse.down();
  await page.mouse.move(b.x - 100, b.y + 12, { steps: 6 });
  await page.mouse.up();
  verifier('Soleil allégé : la Terre s’échappe, dit en direct', await attendre(page, () => document.querySelector('#effets [data-id=annee] b').textContent.includes('s’échappe')), `${avant} → ${await valeur(page, 'annee')}`);
  verifier('l’écart avec le monde réel est écrit', (await page.textContent('#effets [data-id=lumiere] small')).startsWith('réel :'));
  verifier('ce qui n’en dépend pas ne bouge pas (pesanteur)', (await page.textContent('#effets [data-id=g] small')) === '');
  await A(() => { const { u } = window.__univers; for (let i = 0; i < 160; i++) { u.avancer(10 * 86400); window.__univers.jumeau().avancer(10 * 86400); } });
  verifier('quatre ans plus tard, tout a gelé', await attendre(page, () => document.querySelector('#effets [data-id=glace] b').textContent.startsWith('100')), await valeur(page, 'glace'));
  await page.screenshot({ path: path.join(dossier, 'univers-lois.png') });
  await page.click('#effets [data-id=glace] button');
  verifier('toucher un effet dit d’où il vient', (await page.textContent('#effets [data-id=glace] p')).includes('température de la terre'));
  await page.click('#revenir');
  verifier('revenir au monde réel', await attendre(page, () => !window.__univers.etat().jumeau && document.querySelector('#effets [data-id=annee] b').textContent.startsWith('36')), await valeur(page, 'annee'));
  await page.locator('[data-cle=G]').focus();
  await page.keyboard.press('ArrowRight');
  verifier('une loi se change aussi au clavier', await A(() => window.__univers.u.registre.modifiees.includes('G')));
  await page.click('#revenir');
  await page.mouse.click(640, 700);
  verifier('un clic ailleurs ferme l’œil', await attendre(page, () => !document.body.classList.contains('oeil')));

  // Descendre sur Terre, changer le niveau de la mer, puis sauter
  const t2 = await ou(page, 'terre');
  await page.mouse.dblclick(t2.x, t2.y);
  verifier('double-clic : voyage vers la Terre', await attendre(page, () => window.__univers.vue.foyer === 'terre' && !window.__univers.vue.enVoyage));
  await A(() => { const { u, vue } = window.__univers; for (let i = 0; i < 300 && Math.abs(u.heureSolaire(vue.lieu) - 10) > 0.3; i++) u.avancer(600); });
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(dossier, 'univers-terre.png') });
  verifier('la Terre est faite de son relief', await attendre(page, () => window.__univers.dessin.terrain.pret && window.__univers.dessin.terrain.objet.visible));
  const terres = await A(() => window.__univers.u.relief.emergee(0));
  await A(() => window.__univers.u.registre.changer('mer', -120));
  verifier('mer 120 m plus bas : plus de terre ferme', await A(() => window.__univers.u.relief.emergee(-120)) > terres + 0.03, `${(terres * 100).toFixed(1)} % au départ`);
  await A(() => window.__univers.u.registre.retablir());
  const venu = (f) => page.waitForFunction(f, null, { timeout: 40000 }).then(() => true, () => false);
  verifier('la pluie et les rivières arrivent', await venu(() => window.__univers.dessin.terrain.rubans.mailles > 100));
  await venu(() => Number.isFinite(window.__univers.u.deserts));
  const desert = await A(() => window.__univers.u.deserts);
  await A(() => window.__univers.u.registre.changer('tau', 0));
  verifier('sans effet de serre, la pluie se recalcule seule et les déserts avancent', await venu(`window.__univers.u.deserts > ${desert}`), `${(desert * 100).toFixed(0)} % → ${await A(() => (window.__univers.u.deserts * 100).toFixed(0))} %`);
  await A(() => window.__univers.u.registre.retablir());
  await venu(`Math.abs(window.__univers.u.deserts - ${desert}) < 0.02`);
}

async function explorer(nav) {
  const { page, A, venu, lieu } = await surTerre(nav);
  // Explorer : zoomer là où pointe la souris, puis glisser le sol
  const sous = (x, y) => page.evaluate(([X, Y]) => { const l = window.__univers.vue.lieuVu(window.__univers.u, X / 640 - 1, 1 - Y / 380, 1280 / 760); return l && [l.latitude, l.longitude]; }, [x, y]);
  await A(() => { window.__univers.vue.D = 6e6; });
  await page.waitForTimeout(1500);
  const vise = await sous(860, 300);
  await page.mouse.move(860, 300);
  for (let i = 0; i < 5; i++) await page.mouse.wheel(0, -120);
  await page.waitForTimeout(300);
  const vu = await sous(860, 300);
  verifier('la molette descend là où pointe la souris', await A(() => window.__univers.vue.D) < 2e6 && angle(vise, vu) < 0.02, `écart ${(angle(vise, vu) * 6371).toFixed(0)} km`);
  const avantGlisse = await sous(500, 400);
  await page.mouse.move(500, 400);
  await page.mouse.down();
  await page.mouse.move(760, 460, { steps: 12 });
  // On s'arrête avant de lâcher, le temps de quelques images (lentes sans carte graphique) : sinon le globe file sur son élan pendant la mesure.
  await A(() => new Promise((r) => { let n = 4; const f = () => (n-- ? requestAnimationFrame(f) : setTimeout(r, 200)); f(); }));
  await page.mouse.up();
  const apresGlisse = await sous(760, 460);
  verifier('glisser : le sol suit la souris', angle(avantGlisse, apresGlisse) < 0.02, `écart ${(angle(avantGlisse, apresGlisse) * 6371).toFixed(0)} km`);
  const fixe = await lieu();
  const camera = await A(() => window.__univers.vue.camera[0]);
  await page.mouse.move(600, 400);
  await page.mouse.down({ button: 'right' });
  await page.mouse.move(760, 400, { steps: 6 });
  await page.mouse.up({ button: 'right' });
  await page.waitForTimeout(200);
  verifier('glisser avec le bouton droit tourne autour, sans bouger ni ouvrir l’œil', angle(fixe, await lieu()) < 1e-6 && Math.abs(await A(() => window.__univers.vue.camera[0]) - camera) > 1 && !(await A(() => document.body.classList.contains('oeil'))));
  // La mer : le vent la soulève, elle avance ; et le ciel a ses nuages
  await A(() => { const { u, vue } = window.__univers; vue.D = 60; vue.lieu = { latitude: 0.82, longitude: -0.35 }; for (let i = 0; i < 300 && Math.abs(u.heureSolaire(vue.lieu) - 10) > 0.3; i++) u.avancer(600, 0); });
  verifier('au large, le vent soulève des vagues', await venu(() => window.__univers.dessin.terrain.matiere.uniforms.hauteurMer.value > 0.2), await A(() => window.__univers.u.texte('vaguesIci', window.__univers.vue.lieu)));
  const phase = () => A(() => window.__univers.dessin.terrain.matiere.uniforms.houle.value[4].w);
  const p0 = await phase();
  await page.waitForTimeout(400);
  verifier('temps arrêté : la mer aussi', await phase() === p0);
  await page.keyboard.press('p');
  verifier('le temps repart : les vagues avancent', await venu(`window.__univers.dessin.terrain.matiere.uniforms.houle.value[4].w !== ${p0}`));
  await page.keyboard.press('p');
  verifier('des nuages dans le ciel', await venu(() => window.__univers.dessin.nuees.nombre > 20), String(await A(() => window.__univers.dessin.nuees.nombre)));
  verifier('la mer se plie finement sous le regard', await venu(() => { const t = window.__univers.dessin.terrain; return t.mesure.manque === 0 && t.visibles.some((x) => x.n.l >= 16); }));
  await page.screenshot({ path: path.join(dossier, 'univers-mer.png') });
  // La forêt : le Congo, où la loi la met
  await A(() => { const { u, vue } = window.__univers; vue.azimut = 0; vue.D = 150; vue.lieu = { latitude: -0.035, longitude: 0.35 }; for (let i = 0; i < 300 && Math.abs(u.heureSolaire(vue.lieu) - 10) > 0.3; i++) u.avancer(600); });
  verifier('la forêt pousse au Congo sans être dessinée', await venu(() => window.__univers.dessin.verdure.nombre.arbres > 800), String(await A(() => window.__univers.dessin.verdure.nombre.arbres)));
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(dossier, 'univers-foret.png') });
  await A(() => { window.__univers.vue.lieu = { latitude: 0.4, longitude: 0.17 }; });
  verifier('au Sahara, pas un arbre', await venu(() => window.__univers.dessin.verdure.nombre.arbres === 0));
}

// Petite fenêtre : sans carte graphique, une image de forêt en grand prend une seconde.
async function sol(nav) {
  const { page, A, venu, lieu } = await surTerre(nav, { viewport: { width: 800, height: 520 } });
  const chezLui = await A(() => { const l = window.__univers.marcheur.lieu; return `${l.latitude}/${l.longitude}`; });
  await A(() => { window.__univers.vue.D = 5e6; });
  await page.mouse.move(400, 260);
  for (let i = 0; i < 40; i++) await page.mouse.wheel(0, -120);
  verifier('la molette mène jusqu’au sol', await attendre(page, () => window.__univers.vue.D < 5), String(await A(() => window.__univers.vue.D)));
  verifier('le regard est posé sur le relief, à la vraie altitude', await attendre(page, () => { const { u, vue } = window.__univers; return Math.abs(vue.altitude - Math.max(u.niveauEau(vue.lieu), u.altitude(vue.lieu))) < 0.1 && u.altitude(vue.lieu) > 1000; }), `${await A(() => Math.round(window.__univers.vue.altitude))} m`);
  verifier('le sol arrive à la taille des pas', await page.waitForFunction(() => window.__univers.dessin.terrain.visibles.some((x) => x.n.l === 18), null, { timeout: 60000 }).then(() => true, () => false));
  await page.screenshot({ path: path.join(dossier, 'univers-sol.png') });
  await page.keyboard.press('q');
  verifier('la touche A : le monde devient traits', await attendre(page, () => window.__univers.vue.axiome === 1));
  await page.screenshot({ path: path.join(dossier, 'univers-sol-axiome.png') });
  await page.keyboard.press('q');
  await page.keyboard.press('p');
  // Au ras du sol, le regard reste libre ; le Marcheur, lui, n'a jamais bougé.
  const ras = await lieu();
  await page.mouse.move(400, 420);
  await page.mouse.down();
  await page.mouse.move(250, 440, { steps: 5 });
  await page.mouse.up();
  verifier('au ras du sol aussi, glisser déplace le regard', angle(ras, await lieu()) * 6.371e6 > 0.5, `${(angle(ras, await lieu()) * 6.371e6).toFixed(1)} m`);
  verifier('le Marcheur est resté à sa place', await A(() => { const l = window.__univers.marcheur.lieu; return `${l.latitude}/${l.longitude}`; }) === chezLui);
  await A(() => { const { vue } = window.__univers; vue.lieu = { latitude: vue.lieu.latitude + 0.002, longitude: vue.lieu.longitude }; });
  verifier('hors du corps, un seul bouton : revenir', await page.locator('#b-quitter').isVisible() && (await page.locator('#commandes button:visible').count()) === 1 && !(await page.locator('#retour').isVisible()));
  await page.keyboard.press('m');
  verifier('la touche M ramène au Marcheur, là où il était', await venu(() => { const { vue, marcheur, dessin } = window.__univers; return !vue.enVoyage && vue.D < 8 && Math.abs(vue.lieu.latitude - marcheur.lieu.latitude) < 1e-8 && dessin.marcheurVu; }));
  verifier('le regard entre en lui, il se réveille', await attendre(page, () => window.__univers.vue.dedans === 1 && window.__univers.corps.gestes.leve > 0.95));
  await page.keyboard.press('Space');
  verifier('Espace : il saute, son poids et sa vitesse se montrent', await attendre(page, () => ['P = m g', 'v = '].every((x) => document.getElementById('noms').textContent.includes(x))));
  await page.screenshot({ path: path.join(dossier, 'univers-saut.png') });
  verifier('il retombe et les flèches s’effacent', await attendre(page, () => window.__univers.marcheur.auSol && document.getElementById('noms').textContent === ''));
}

/** Le Marcheur dans le Sahara, à dix heures : pas un arbre, donc des images rapides. */
async function auDesert(page, la = 22.92, lo = 9.74) {
  await page.evaluate(([la, lo]) => {
    const { u, vue, marcheur } = window.__univers;
    vue.foyer = 'terre'; vue.D = 7; vue.lieu = { latitude: la * Math.PI / 180, longitude: lo * Math.PI / 180 };
    marcheur.poser(vue.lieu);
    for (let i = 0; i < 300 && Math.abs(u.heureSolaire(vue.lieu) - 10) > 0.3; i++) u.avancer(600);
  }, [la, lo]);
  await page.waitForFunction(() => { const { dessin } = window.__univers; const t = dessin.terrain; return dessin.marcheurVu && t.mesure.manque === 0 && t.partis.size === 0 && t.visibles.some((x) => x.n.l === 18); }, null, { timeout: 40000 });
}

/** Revenir dans son corps, et attendre qu'il soit debout. */
async function entrer(page) {
  await page.keyboard.press('m');
  await page.waitForFunction(() => { const { vue, corps } = window.__univers; return vue.dedans === 1 && corps.gestes.leve > 0.95; }, null, { timeout: 40000 });
}

/** On est le Marcheur : il marche, court, saute ; puis on quitte son corps, on explore jusqu'à l'espace, et l'on revient. */
async function marche(nav) {
  const { page, A } = await surTerre(nav, { viewport: { width: 640, height: 400 } });
  await auDesert(page);
  const chemin = (a, b) => angle(a, b) * 6.371e6;
  const lui = () => A(() => { const l = window.__univers.marcheur.lieu; return [l.latitude, l.longitude]; });
  const etat = (e) => page.waitForFunction((x) => window.__univers.marcheur.etat === x, e, { timeout: 30000 }).then(() => true, () => false);
  const vue = () => A(() => { const { vue: v, corps: c } = window.__univers; return { D: v.D, foyer: v.foyer, recul: c.recul, dedans: v.dedans }; });
  await entrer(page);
  const a = await lui();
  await page.keyboard.down('KeyD');
  verifier('D : il marche', await etat('marche'));
  await page.keyboard.down('Shift');
  verifier('avec Maj : il court', await etat('course'));
  await page.screenshot({ path: path.join(dossier, 'univers-course.png') });
  await page.keyboard.up('KeyD');
  await page.keyboard.up('Shift');
  verifier('on lâche : il s’arrête', await etat('debout'));
  const b = await lui();
  verifier('il a avancé vers la droite de l’image, même si le temps du monde est arrêté', b[1] > a[1] && chemin(a, b) > 0.5 && await A(() => window.__univers.etat().pause), `${chemin(a, b).toFixed(1)} m`);
  await page.keyboard.press('Space');
  verifier('Espace : il saute', await etat('air'));
  await etat('debout');
  // La molette recule l'œil derrière lui : elle ne quitte jamais son corps, et le monde ne change pas d'échelle.
  await page.mouse.move(320, 200);
  for (let i = 0; i < 40; i++) await page.mouse.wheel(0, 120);
  await page.waitForTimeout(400);
  const v = await vue();
  verifier('dans son corps, la molette éloigne seulement l’œil', v.recul > 6 && v.recul <= 7 && v.dedans === 1 && v.foyer === 'terre' && v.D < 60, JSON.stringify(v));
  // On quitte son corps : la même molette mène jusqu'au système solaire.
  await page.click('#b-quitter');
  verifier('quitter son corps : il s’endort, le regard se détache', await attendre(page, () => window.__univers.vue.dedans === 0 && window.__univers.corps.gestes.sommeil > 0.9));
  const c = await lui();
  await page.mouse.move(320, 200);
  for (let i = 0; i < 150 && (await vue()).foyer === 'terre' && (await vue()).D < 1e9; i++) await page.mouse.wheel(0, 400);
  verifier('hors du corps, la même molette mène jusque dans l’espace', (await vue()).D > 5e7, `${(await vue()).D.toExponential(1)} m`);
  verifier('lui n’a pas bougé', chemin(c, await lui()) < 0.01);
  await page.click('#b-quitter');
  verifier('Revenir : de l’espace, on rentre dans son corps', await attendre(page, () => window.__univers.vue.dedans === 1 && window.__univers.corps.etat === 'marcheur'));
}

/** Le temps filé jusqu'aux millénaires : le sol s'use, les deltas avancent, puis tout revient. */
/** Les arbres arrêtent le corps et l'œil sans jamais disparaître ; ce qu'il ramasse va dans son sac, et le nourrit. */
async function recolte(page, A, passer) {
  await A(() => { const { corps: c } = window.__univers; if (c.etat !== 'humain') c.devenir('homme2'); });
  await passer(1);
  verifier('barre de vie et jauges, sans couvrir un bouton', await A(() => { const j = document.getElementById('jauges'), r = j.getBoundingClientRect(); return !j.hidden && j.querySelectorAll('[role=meter]').length === 6 && +document.getElementById('j-vie').getAttribute('aria-valuenow') > 90 && ![...document.querySelectorAll('#commandes button')].filter((b) => b.offsetParent).some((b) => { const q = b.getBoundingClientRect(); return q.left < r.right && q.right > r.left && q.top < r.bottom && q.bottom > r.top; }); }));
  await A(() => { const { corps: c } = window.__univers; c.vie.sang = 0.76; }); await passer(0.2);
  verifier('un coup : la vie baisse, les bords rougissent', await A(() => +document.getElementById('j-vie').getAttribute('aria-valuenow') < 55 && +document.querySelector('#effets-corps .coup').style.opacity > 0.3));
  await A(() => { window.__univers.corps.vie.sang = 1; }); await passer(1.5);
  // Un arbre planté devant lui : cette scène est au désert.
  const bois = await A(() => {
    const { corps: c } = window.__univers, q = c.prise;
    c.autourDeLui.arbres = () => [{ cle: 'essai', graine: 0.42, conifere: false, large: 3, e: 4 - q.x, n: q.z, h: 10, bois: [{ a: [0, 0, 0], b: [0, 6, 0], r: 0.3 }], feuilles: [{ p: [0, 7, 0], r: 2, h: 0 }] }];
    [q.x, q.z, q.vx, q.vz] = [0, 0, 0, 0]; q.y = c.fond(0, 0); q.cap = 0; c.luArbres = -9; c.regard.lacet = 0; c.touches.add('KeyW');
    let pres = 9; for (let i = 0; i < 330; i++) { window.__univers.avancer(1 / 30); pres = Math.min(pres, Math.hypot(q.x - 4, q.z)); }
    c.touches.clear(); return pres;
  });
  verifier('un tronc l’arrête', bois > 0.4 && bois < 1.2, bois);
  verifier('dos à l’arbre, l’œil reste devant le tronc', await A(() => { const { corps: c } = window.__univers, q = c.prise; [q.x, q.z] = [5, 0]; q.y = c.fond(5, 0); c.regard.lacet = 0; for (let i = 0; i < 30; i++) window.__univers.avancer(1 / 30); return c.loin < 1.3; }));
  const sorte = await A(() => { const { corps: c } = window.__univers, q = c.prise; c.recoltes.poser('fruit', q.x + 0.3, q.z); c.luArbres = -9; return 1; });
  await passer(0.3);
  verifier('un fruit à terre s’offre à la main', sorte && /Prendre un fruit/.test(await page.getAttribute('#b-prendre', 'aria-label') ?? ''));
  await page.tap('#b-prendre'); await passer(3);
  verifier('il va dans le sac', await A(() => window.__univers.corps.sac.nombre('fruit') === 1));
  await A(() => { window.__univers.corps.vie.manque = 5e6; });
  await page.tap('#b-sac'); await page.screenshot({ path: path.join(dossier, 'univers-sac.png') });
  await page.tap('#v-sac [data-sorte=fruit]'); await page.tap('#v-sac [data-user=manger]'); await passer(7);
  verifier('le manger apaise la faim, et le sac est vide', await A(() => window.__univers.corps.sac.vide && window.__univers.corps.vie.manque < 4.9e6));
}

/** La forme humaine : plus de pouvoirs, un corps qui a froid, soif et mal ; on n'en sort qu'en dormant ou en mourant. */
async function humain(nav) {
  const { page } = await surTerre(nav, { ...devices['iPhone 13 landscape'], deviceScaleFactor: 1 });
  const A = (f, x) => page.evaluate(f, x);
  await auDesert(page);
  await entrer(page);
  /** Avance le monde entier par petits pas, sans attendre l'écran. */
  const passer = (s) => A((n) => { for (let i = 0; i < n * 30; i++) window.__univers.avancer(1 / 30); }, s);
  const vie = () => A(() => { const { corps: c } = window.__univers; return { etat: c.etat, endormi: c.endormi, mort: c.vie?.mort ?? null, jambe: c.vie?.jambe ?? 0, sang: c.vie?.sang ?? 1, morts: c.traces.morts }; });
  await page.tap('#b-pouvoirs'); await page.tap('#b-visages');
  verifier('les pouvoirs mènent à neuf humains', await attendre(page, () => document.querySelectorAll('#v-visages canvas').length === 9));
  await page.screenshot({ path: path.join(dossier, 'univers-visages.png') });
  await page.tap('[data-personne=homme2]');
  verifier('forme humaine : ni pouvoirs, ni sortie du corps', (await vie()).etat === 'humain' && await page.isHidden('#b-pouvoirs') && await page.isHidden('#b-quitter') && await page.isHidden('#b-redevenir'));
  await passer(1);
  await A(() => { const { corps: c } = window.__univers; c.redevenir(); c.quitter(); });
  verifier('éveillé, il ne peut ni redevenir le Marcheur, ni partir', (await vie()).etat === 'humain');
  verifier('le temps ne lui obéit plus : une minute par seconde', await A(() => { const { u } = window.__univers, a = u.age ?? 0, h = window.__univers.corps.horloge; window.__univers.avancer(0.05); return Math.abs(window.__univers.corps.horloge - h - 3) < 1e-6 && a >= 0 && !window.__univers.etat().pause; }));
  await A(() => { const { corps: c } = window.__univers; c.vie.T = 33.5; c.vie.mouille = 1; });
  await passer(2);
  verifier('glacé et trempé, il est plus faible, et le dit', await A(() => window.__univers.corps.prise.force < 0.8 && window.__univers.corps.gestes.lourd > 0) );
  await A(() => { const { corps: c } = window.__univers; c.vie.T = 37; c.vie.mouille = 0; c.posture('couche'); });
  await passer(9);
  verifier('couché sans bouger, il s’endort : le bouton du Marcheur revient', (await vie()).endormi && await page.isVisible('#b-redevenir'));
  await page.screenshot({ path: path.join(dossier, 'univers-dort.png') });
  await page.tap('#b-redevenir'); await passer(4);
  verifier('en dormant, il redevient le Marcheur', (await vie()).etat === 'marcheur' && await page.isVisible('#b-pouvoirs') && await A(() => document.getElementById('voile').style.opacity === '0'));
  const tomber = (h) => A((k) => { const { corps: c } = window.__univers; if (c.etat !== 'humain') c.devenir('femme2'); c.prise.posture = 'debout'; c.prise.y += k; c.prise.vy = 0; c.prise.milieu = 'air'; }, h);
  await recolte(page, A, passer);
  await tomber(8.5); await passer(4);
  const blesse = await vie();
  verifier('une chute de huit mètres : l’os casse et sort, le sang coule au sol', blesse.jambe > 0.9 && blesse.sang < 1 && !blesse.mort && await A(() => window.__univers.corps.traces.taches > 0), JSON.stringify(blesse));
  await tomber(30); await passer(3.5);
  verifier('de trente mètres, il meurt', (await vie()).mort === 'chute');
  await page.screenshot({ path: path.join(dossier, 'univers-mort.png') });
  await passer(6);
  const apres = await vie();
  verifier('le corps reste ; le Marcheur se relève', apres.etat === 'marcheur' && apres.morts === 1);
  await tomber(30); await A(() => { const { corps: c } = window.__univers; c.redevenir(); });
  await A(() => { window.__univers.corps.vie && (window.__univers.corps.vie.mort = 'froid'); }); await passer(6.5);
  await A(() => window.__univers.corps.devenir('enfant')); await passer(1.2); await tomber(30); await passer(9);
  verifier('d’un enfant, ni plaie ni dépouille', (await vie()).etat === 'marcheur' && (await vie()).morts === 2);
}

async function erosion(nav) {
  const { page, A, venu } = await surTerre(nav, { viewport: { width: 640, height: 380 } });
  const placer = (la, lo, D) => page.evaluate(([la, lo, D]) => { const { vue } = window.__univers; vue.lieu = { latitude: la * Math.PI / 180, longitude: lo * Math.PI / 180 }; vue.D = D; }, [la, lo, D]);
  const cote = () => A(() => { const { relief } = window.__univers.dessin.terrain; const h = (la, lo) => { const [a, o] = [la * Math.PI / 180, lo * Math.PI / 180]; return relief.altitude([Math.cos(a) * Math.cos(o), Math.sin(a), -Math.cos(a) * Math.sin(o)], 30000); }; return { delta: h(21.5, 90), mont: h(28, 86.9) }; });
  const calme = () => venu(() => { const e = window.__univers.erosion(); return !e.enVol && !e.enRoute && !e.prepare && window.__univers.dessin.terrain.relief.mue >= 1; });
  const filer = async (ans) => {
    if (await A(() => window.__univers.etat().pause)) await page.keyboard.press('p');
    await page.mouse.move(320, 190);
    await page.keyboard.down('Shift');
    for (let i = 0; i < 45; i++) await page.mouse.wheel(0, -200);
    await page.keyboard.up('Shift');
    const la = await page.waitForFunction((a) => window.__univers.u.age > a, ans, { timeout: 40000 }).then(() => true, () => false);
    await page.keyboard.press('p');
    return la && calme();
  };
  await placer(21.5, 90, 1.2e6);
  const avant = await cote();
  const jour = await A(() => window.__univers.u.systeme.maintenant);
  verifier('Maj + molette : le temps file jusqu’aux millions d’années', await filer(3e6), await page.textContent('#temps'));
  verifier('les astres sont restés à leur place', (await A(() => window.__univers.u.systeme.maintenant)) - jour < 400 * 86400);
  const apres = await cote();
  verifier('la montagne a baissé', apres.mont < avant.mont - 100, `${avant.mont.toFixed(0)} → ${apres.mont.toFixed(0)} m`);
  verifier('le delta du Gange a gagné sur la mer', avant.delta < 0 && apres.delta > 0, `${avant.delta.toFixed(0)} → ${apres.delta.toFixed(0)} m`);
  verifier('ce qu’on voit est taillé sur le nouveau sol', await venu(() => { const t = window.__univers.dessin.terrain; return t.mesure.manque === 0 && t.visibles.every((x) => x.p.age === t.age); }));
  await page.screenshot({ path: path.join(dossier, 'univers-erosion.png') });

  // Changer une loi, vieillir encore, puis revenir au monde réel : le sol d'avant le changement.
  await page.keyboard.press('Enter');
  verifier('l’œil des lois montre l’usure du sol', (await valeur(page, 'boue')).includes('tonnes'), `${await valeur(page, 'usureIci')} ; ${await valeur(page, 'boue')}`);
  await page.locator('[data-cle=usure]').first().focus();
  await page.keyboard.press('PageUp');
  await page.keyboard.press('Escape');
  verifier('sous l’usure doublée, le temps file encore', await filer(await A(() => window.__univers.u.age + 1e6)));
  await page.keyboard.press('Enter');
  await page.click('#revenir');
  await venu(() => !window.__univers.erosion().prepare);
  await calme();
  const reel = await cote();
  verifier('revenir au monde réel rend le sol d’avant le changement', Math.abs(reel.mont - apres.mont) < 0.01, `${reel.mont.toFixed(1)} m`);
  await page.click('#rajeunir');
  await calme();
  const jeune = await cote();
  verifier('retrouver le relief d’aujourd’hui : exactement le même', jeune.mont === avant.mont && await A(() => window.__univers.u.age === 0));
  await page.close();
}

/** Au doigt : on le prend par la main, un second doigt le fait sauter. */
async function courants(nav) {
  const { page, A, venu } = await surTerre(nav, { viewport: { width: 640, height: 380 } });
  const placer = (la, lo, D) => page.evaluate(([la, lo, D]) => { const { u, vue } = window.__univers; vue.lieu = { latitude: la * Math.PI / 180, longitude: lo * Math.PI / 180 }; vue.D = D; for (let i = 0; i < 300 && Math.abs(u.heureSolaire(vue.lieu) - 10) > 0.3; i++) u.avancer(600, 0); }, [la, lo, D]);
  // Une plage des Landes : l'eau doit bouger jusqu'au sable
  await placer(44.5, -1.264, 300);
  // Certains jours, le vent vient de la terre et la mer est plate : on attend un jour de houle, quinze jours au plus.
  for (let k = 0; k < 45 && await A(() => { const t = window.__univers.dessin.terrain; return !(t.matiere.uniforms.hauteurMer.value > 0.5 && t.vagues.bord[0] > 0.05); }); k++) {
    await A(() => window.__univers.u.avancer(0, 8 * 3600));
    await page.waitForTimeout(400);
  }
  verifier('à la côte, il y a de la houle', await venu(() => window.__univers.dessin.terrain.matiere.uniforms.hauteurMer.value > 0.2 && window.__univers.dessin.terrain.vagues.bord[0] > 0.02), String(await A(() => window.__univers.dessin.terrain.vagues.bord[0].toFixed(2))));
  // Le rivage est là où la première eau touche la terre, sur une ligne d'ouest en est : on le suit dans l'image même.
  const rive = () => A(() => {
    // Les points ne se lisent que juste après le dessin.
    const { rendu, scene, camera } = window.__univers.dessin;
    rendu.render(scene, camera);
    const g = rendu.getContext();
    const [L, H] = [g.drawingBufferWidth, g.drawingBufferHeight];
    const l = [];
    for (const f of [0.3, 0.4, 0.5, 0.6]) {
      const p = new Uint8Array(L * 4);
      g.readPixels(0, Math.round(H * f), L, 1, g.RGBA, g.UNSIGNED_BYTE, p);
      let x = 0;
      for (let i = 0; i < L; i++) if (p[4 * i + 2] > p[4 * i] + 4) x = i;
      l.push(x / L);
    }
    return l;
  });
  await page.waitForTimeout(1500);
  if (await A(() => window.__univers.etat().pause)) await page.keyboard.press('p');
  const vues = [];
  for (let i = 0; i < 7; i++) { vues.push(await rive()); await page.waitForTimeout(700); }
  const course = Math.max(...vues[0].map((_, k) => Math.max(...vues.map((v) => v[k])) - Math.min(...vues.map((v) => v[k]))));
  verifier('au rivage même, l’eau avance et se retire', course > 0.004, `${(course * 100).toFixed(1)} % de l’image`);
  await page.screenshot({ path: path.join(dossier, 'univers-plage.png') });
  await page.keyboard.press('p');
  // De haut : les fils des courants
  await placer(38, -50, 6e6);
  await page.keyboard.press('p');
  verifier('vus de haut, les courants se tracent sur la mer', await venu(() => window.__univers.dessin.derives.nombre > 150), String(await A(() => window.__univers.dessin.derives.nombre)));
  await page.waitForTimeout(2500);
  await page.screenshot({ path: path.join(dossier, 'univers-courants.png') });
  await page.keyboard.press('p');
  // L'œil des lois : couper la prise du vent arrête la mer
  await placer(52, -12, 3e6);
  await page.keyboard.press('Enter');
  verifier('l’œil des lois dit ce que la mer apporte à l’Irlande', /^\+ [1-9]/.test(await valeur(page, 'apportMarin')), `${await valeur(page, 'apportMarin')} ; ${await valeur(page, 'courantIci')} ; ${await valeur(page, 'plongeIci')}`);
  verifier('la prise du vent et l’eau qui plonge se changent là', await page.locator('[data-cle=prise]').count() > 0 && await page.locator('[data-cle=plonge]').count() > 0);
  await A(() => window.__univers.u.registre.changer('plonge', 0));
  verifier('sans eau qui plonge, l’Irlande perd sa douceur', await venu(() => window.__univers.u.pluies.marins.plonge.every((x) => x === 0)), await A(() => window.__univers.u.texte('apportMarin', window.__univers.vue.lieu)));
}

async function pourquoi(nav) {
  const { page, A, venu } = await surTerre(nav, { viewport: { width: 1000, height: 560 } });
  const placer = (la, lo, D) => page.evaluate(([la, lo, D]) => { const { vue } = window.__univers; vue.lieu = { latitude: la * Math.PI / 180, longitude: lo * Math.PI / 180 }; vue.D = D; }, [la, lo, D]);
  const titre = () => page.textContent('#lois h2');
  // Le Sahara, vu de haut : clic droit sur le sol
  await placer(23, 12, 3e6);
  await page.waitForTimeout(1500);
  const regard = await A(() => JSON.stringify(window.__univers.vue.lieu));
  await page.mouse.click(520, 290, { button: 'right' });
  verifier('toucher le Sahara : l’œil des lois dit « Désert »', (await titre()) === 'Désert', await titre());
  const causes = () => A(() => [...document.querySelectorAll('#lois .cause')].map((x) => x.textContent));
  const c = await causes();
  verifier('il remonte les causes, avec leurs nombres', c.length >= 3 && c.some((x) => /mm d’eau par an/.test(x)) && c.some((x) => /°C/.test(x)), c.slice(0, 2).join(' '));
  verifier('chaque cause a sa loi, et un nombre à changer', await A(() => [...document.querySelectorAll('#lois .cause')].filter((x) => x.parentElement.querySelector('.nombre')).length >= 3));
  verifier('la vue n’a pas bougé', regard === await A(() => JSON.stringify(window.__univers.vue.lieu)));
  verifier('les nuages se replient', await venu(() => window.__univers.dessin.chemin.fondu > 0.98));
  await page.screenshot({ path: path.join(dossier, 'univers-pourquoi-desert.png') });
  await page.keyboard.press('Escape');
  verifier('l’œil fermé, les traits s’effacent et les nuages reviennent', await venu(() => window.__univers.dessin.chemin.fondu < 0.02));
  // Une vallée des Alpes : le chemin de l'eau
  await placer(46.2, 7.4, 30000);
  await page.waitForTimeout(2500);
  await page.mouse.click(520, 290, { button: 'right' });
  verifier('l’eau d’ici trace son chemin jusqu’à la mer', await venu(() => window.__univers.dessin.chemin.nombre > 20) && await venu(() => /jusqu’à la mer/.test(document.querySelector('#lois .goutte')?.textContent)), await page.textContent('#lois .goutte'));
  await page.waitForTimeout(3000);
  await page.screenshot({ path: path.join(dossier, 'univers-pourquoi-goutte.png') });
  // Changer une loi : le lieu devient autre chose, et l'œil dit ce qu'il est dans le monde réel
  const avant = await titre();
  await page.locator('#lois [data-cle=photo]').first().focus();
  await A(() => window.__univers.oeil.cmd.avantChangement());
  await A(() => window.__univers.u.registre.changer('tau', 0.2));
  await A(() => { for (let i = 0; i < 40; i++) window.__univers.u.avancer(30 * 86400); });
  verifier('Terre refroidie : le lieu change de nom, le vrai est rappelé', await venu(() => /Dans le monde réel/.test(document.querySelector('#lois .reel')?.textContent)), `${avant} → ${await titre()} ; ${await page.textContent('#lois .reel')}`);
  await page.click('#revenir');
  verifier('revenu au monde réel, il redevient ce qu’il était', await page.waitForFunction((x) => document.querySelector('#lois h2').textContent === x, avant, { timeout: 30000 }).then(() => true, () => false), await titre());
}

async function doigt(nav) {
  const page = await ouvrir(nav, { ...devices['iPhone 13 landscape'], deviceScaleFactor: 1 });
  const cdp = await page.context().newCDPSession(page);
  const doigts = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  await auDesert(page);
  await entrer(page);
  const boite = await page.locator('#manche').boundingBox();
  const [x, y] = [boite.x + boite.width / 2, boite.y + boite.height / 2];
  const lon = await page.evaluate(() => window.__univers.marcheur.lieu.longitude);
  await doigts('touchStart', [[x, y]]);
  for (let i = 1; i <= 6; i++) await doigts('touchMove', [[x + 7 * i, y]]);
  verifier('iPhone : le pouce le mène vers la droite', await attendre(page, (l) => window.__univers.marcheur.lieu.longitude > l + 5e-8 && ['marche', 'course'].includes(window.__univers.marcheur.etat), lon));
  await page.screenshot({ path: path.join(dossier, 'univers-iphone-marche.png') });
  await doigts('touchEnd', []);
  verifier('iPhone : on lève le pouce, il s’arrête', await attendre(page, () => window.__univers.marcheur.etat === 'debout'));
  const loin = async () => {
    // À droite, loin des boutons : à gauche, un doigt mène.
    await doigts('touchStart', [[360, 60], [500, 100]]);
    for (let i = 1; i <= 6; i++) await doigts('touchMove', [[360 + 8 * i, 60 + 2 * i], [500 - 8 * i, 100 - 2 * i]]);
    await doigts('touchEnd', []);
    await page.waitForTimeout(300);
    return page.evaluate(() => { const { vue, corps } = window.__univers; return [vue.D, corps.recul, vue.dedans]; });
  };
  const avant = await page.evaluate(() => window.__univers.corps.recul);
  const mene = await loin();
  verifier('iPhone : pincer en le menant éloigne seulement l’œil', mene[1] > avant && mene[2] === 1 && mene[0] < 60, String(mene));
  await page.tap('#b-quitter');
  await attendre(page, () => window.__univers.vue.dedans === 0);
  const D = await page.evaluate(() => window.__univers.vue.D);
  verifier('iPhone : hors du corps, le même geste explore', (await loin())[0] > D * 1.5);
}

async function telephone(nav) {
  const page = await ouvrir(nav, devices['iPhone 13 landscape']);
  const cdp = await page.context().newCDPSession(page);
  const [cx, cy] = await page.evaluate(() => [innerWidth / 2, innerHeight / 2]);
  const doigts = (type, pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  const geste = async (f, n = 14) => {
    await doigts('touchStart', f(0));
    for (let i = 1; i <= n; i++) await doigts('touchMove', f(i / n));
    await doigts('touchEnd', []);
  };
  const etat = () => page.evaluate(() => ({ D: window.__univers.vue.D, f: window.__univers.etat().facteur, c: window.__univers.vue.camera[0] }));

  const e0 = await etat();
  await geste((k) => [[cx - 40 - 120 * k, cy], [cx + 40 + 120 * k, cy]]);
  const e1 = await etat();
  verifier('iPhone : écarter les doigts rapproche, sans toucher au temps', e1.D < e0.D * 0.5 && e1.f === e0.f, `${e0.D.toExponential(1)} → ${e1.D.toExponential(1)}`);
  await geste((k) => { const a = k * 1.4; return [[cx - 90 * Math.cos(a), cy - 90 * Math.sin(a)], [cx + 90 * Math.cos(a), cy + 90 * Math.sin(a)]]; });
  const e2 = await etat();
  verifier('iPhone : tourner deux doigts accélère le temps, sans changer l’échelle', e2.f > 2 && e2.D === e1.D, `× ${e2.f.toFixed(1)}`);
  await geste((k) => [[cx - 80 + 160 * k, cy + 60]]);
  await page.waitForTimeout(200);
  verifier('iPhone : glisser tourne la vue', Math.abs((await etat()).c - e2.c) > 1);

  await geste((k) => [[cx - 60, cy - 60 + 130 * k], [cx + 60, cy - 60 + 130 * k]]);
  const e3 = await page.evaluate(() => [window.__univers.vue.regard, window.__univers.vue.D]);
  verifier('iPhone : descendre deux doigts change de regard, sans changer l’échelle', e3[0] > 0.3 && e3[1] === e2.D, `regard ${e3[0].toFixed(2)}`);

  await doigts('touchStart', [[cx, cy]]);
  await page.waitForTimeout(800);
  await doigts('touchEnd', []);
  verifier('iPhone : appui long ouvre l’œil des lois', await attendre(page, () => document.body.classList.contains('oeil')));
  await page.waitForTimeout(500);
  await page.screenshot({ path: path.join(dossier, 'univers-iphone.png') });
  verifier('iPhone : les deux volets laissent le monde visible et rien ne déborde', await page.evaluate(() => {
    const [a, b] = ['lois', 'effets'].map((i) => document.getElementById(i));
    return a.getBoundingClientRect().right < b.getBoundingClientRect().left + 40 && [a, b].every((x) => x.scrollWidth <= x.clientWidth + 1) && document.documentElement.scrollWidth <= innerWidth;
  }));
  const b = await page.locator('[data-cle=m_soleil]').first().boundingBox();
  await geste((k) => [[b.x + 30 + 90 * k, b.y + 12]]);
  verifier('iPhone : glisser un nombre change la loi', await page.evaluate(() => window.__univers.u.registre.valeur('m_soleil') > 3e30));
}

/** La gazelle : la rejoindre, la mener, la laisser brouter, voir son cœur, et ce que dit l'œil des lois. */
/** Fabriquer, abattre, faire du feu ; et ce que le feu fait de l'herbe, des bêtes et de lui. */
async function feu(nav) {
  const { page } = await surTerre(nav, { ...devices['iPhone 13 landscape'], deviceScaleFactor: 1 });
  const A = (f, x) => page.evaluate(f, x);
  await auDesert(page, 7, 22);
  await entrer(page);
  const passer = (s) => A((n) => { for (let i = 0; i < n * 30; i++) window.__univers.avancer(1 / 30); }, s);
  const sac = () => A(() => Object.fromEntries(window.__univers.corps.sac.contenu));
  await A(() => { window.__univers.corps.devenir('homme4'); }); await passer(1.5);
  /** Ouvre le sac, choisit, et touche le seul bouton qui assemble. */
  const assembler = async (...l) => { await page.tap('#b-sac'); for (const x of l) await page.tap(`#v-sac [data-sorte=${x}]`); const nom = await page.getAttribute('#v-sac [data-user=assembler]', 'aria-label').catch(() => null); await page.tap('#v-sac [data-user=assembler]'); await passer(6); return nom; };
  await A(() => { const { sac: s } = window.__univers.corps; s.mettre('pierre', 2, 0.9); s.mettre('bois', 1); s.mettre('fibre', 2); });
  await page.tap('#b-sac'); await page.tap('#v-sac [data-sorte=bois]'); await page.tap('#v-sac [data-sorte=fibre]');
  verifier('deux choses qui ne vont pas ensemble : aucun bouton d’assemblage', await page.locator('#v-sac [data-user=assembler]').count() === 0 && (await page.textContent('#v-sac output')).length > 5);
  await page.tap('#b-sac');
  const noms = [await assembler('pierre'), await assembler('bois', 'eclat'), await assembler('fibre'), await assembler('baton', 'taillant', 'corde')];
  verifier('deux pierres, une branche et des fibres deviennent une hache', noms.at(-1) === 'Une hache' && await A(() => window.__univers.corps.choses.objet?.nom === 'la hache') && (await sac()).eclat >= 1, JSON.stringify([noms, await sac()]));
  verifier('le bouton de frappe devient celui de la hache', await page.getAttribute('#b-frapper', 'aria-label') === 'Abattre la hache');
  const coupe = await A(() => {
    const { corps: c } = window.__univers, q = c.prise, vrais = c.autourDeLui.arbres, X = q.x + 1, Z = q.z; let la = true;
    c.autourDeLui.arbres = () => (la ? [{ cle: 'essai', graine: 0.4, conifere: false, large: 2, e: X - q.x, n: q.z - Z, h: 6, bois: [{ a: [0, 0, 0], b: [0, 4, 0], r: 0.12 }], feuilles: [] }] : []);
    const { abattre } = c.autourDeLui; let dit = 0; c.autourDeLui.abattre = () => { la = false; dit++; };
    q.cap = c.regard.lacet = 0; c.luArbres = -9; let n = 0;
    for (; n < 40 && !dit; n++) { q.agir('abattre', 0); q.cap = 0; for (let i = 0; i < 40; i++) window.__univers.avancer(1 / 30); }
    c.autourDeLui.arbres = vrais; c.autourDeLui.abattre = abattre; c.luArbres = -9;
    for (let i = 0; i < 20; i++) window.__univers.avancer(1 / 30);
    return { n, bois: c.recoltes.la.filter((x) => x.cle.startsWith('pose') && (x.sorte === 'buche' || x.sorte === 'vert')).length };
  });
  verifier('plusieurs coups, puis l’arbre tombe et laisse son bois', coupe.n > 2 && coupe.n < 40 && coupe.bois > 1, JSON.stringify(coupe));
  // Allumer.
  await page.tap('#b-sac'); await page.tap('#v-sac [data-user=ranger]');
  verifier('la hache se range dans le sac', await A(() => !window.__univers.corps.choses.tenu) && await page.locator('#v-sac [data-outil]').count() === 1);
  await page.tap('#b-sac'); await A(() => { const { corps: c } = window.__univers; c.recoltes.poses = []; c.luArbres = -9; c.sac.mettre('bois', 3); c.sac.mettre('fibre', 1); });
  await page.tap('#b-sac'); await page.tap('#v-sac [data-sorte=bois]'); await page.screenshot({ path: path.join(dossier, 'univers-fabrique.png') }); await page.tap('#v-sac [data-user=assembler]');
  await passer(2);
  verifier('il frotte deux bois à genoux', await A(() => window.__univers.corps.prise.action?.nom === 'frotter' && window.__univers.corps.chauffe > 60));
  for (let i = 0; i < 6 && !(await A(() => window.__univers.corps.feux.foyers.length)); i++) await passer(4);
  verifier('le bois rougit, il souffle, le feu prend', await A(() => { const [f] = window.__univers.corps.feux.foyers; return !!f && f.T > 300; }));
  await passer(1);
  const bois = (await sac()).bois;
  verifier('près du feu, la main propose de le nourrir', /Nourrir le feu/.test(await page.getAttribute('#b-prendre', 'aria-label') ?? ''), JSON.stringify([await page.getAttribute('#b-prendre', 'aria-label'), await sac(), await A(() => { const { corps: c } = window.__univers, [f] = c.feux.foyers; return [f.etat, f.bois, f.T, c.prise.milieu, Math.hypot(f.x - c.prise.x, f.z - c.prise.z), c.offre?.nom, c.choses.aPortee(c.prise)?.o.nom]; })]));
  await page.tap('#b-prendre'); await passer(2.8);
  verifier('la branche passe du sac au feu', ((await sac()).bois ?? 0) === bois - 1 && await A(() => window.__univers.corps.feux.foyers[0].morceaux.length >= 2));
  verifier('sa chaleur le touche', await A(() => { const { corps: c } = window.__univers, { x, y, z } = c.prise; return c.feux.recu(x, y + 0.5, z) > 200; }));
  await page.screenshot({ path: path.join(dossier, 'univers-feu.png') });
  // L'herbe prend, une gazelle s'enfuit.
  const course = await A(() => {
    const { corps: c, gazelle: g, marcheur: m, u } = window.__univers, q = c.prise; c.vie.brulure = 0; c.feux.recu = () => 0;
    g.naitre({ latitude: m.lieu.latitude + 40 / 6.371e6, longitude: m.lieu.longitude + 5e-6 });
    for (let i = 0; i < 60; i++) window.__univers.avancer(1 / 30);
    const la = { ...g.marche.lieu }, loin = () => Math.hypot(g.marche.lieu.latitude - la.latitude, g.marche.lieu.longitude - la.longitude) * 6.371e6;
    for (let i = 0; i < 6; i++) c.feux.incendie.prendre(q.x + 3 * i - 7, q.z - 30, { T: 28, vent: 3, pluie: 0, o2: 0.21 });
    let vite = 0; for (let i = 0; i < 300; i++) { window.__univers.avancer(1 / 30); vite = Math.max(vite, Math.hypot(...g.marche.v)); }
    return { feux: c.feux.incendie.nombre, noires: u.paturage.brulees.size, loin: loin(), vite };
  });
  verifier('le feu court dans l’herbe sèche et la noircit', course.feux > 10 && course.noires > 3, JSON.stringify(course));
  verifier('la gazelle fuit le feu', course.loin > 15 && course.vite > 4, JSON.stringify(course));
  await page.screenshot({ path: path.join(dossier, 'univers-incendie.png') });
  // Dans les flammes, il meurt.
  await A(() => { const { corps: c } = window.__univers; delete c.feux.recu; c.feux.allumer(c.prise.x, c.prise.z, [{ masse: 0.6, eau: 0.05 }, { masse: 0.6, eau: 0.05 }]); });
  await passer(1.2);
  verifier('debout dans le feu, sa peau brûle et la vie baisse', await A(() => window.__univers.corps.vie.brulure > 0.03 && +document.getElementById('j-vie').getAttribute('aria-valuenow') < 97), await A(() => window.__univers.corps.vie?.brulure));
  for (let i = 0; i < 12 && !(await A(() => window.__univers.corps.vie?.mort)); i++) await passer(1);
  verifier('s’il y reste, le feu le tue', await A(() => window.__univers.corps.vie?.mort === 'feu'));
  await passer(7);
  // Changer la loi : sans assez d'oxygène, plus aucune flamme.
  const eteint = await A(() => {
    const { corps: c, u } = window.__univers, q = c.prise; const f = c.feux.allumer(q.x + 4, q.z, [{ masse: 0.6, eau: 0.05 }, { masse: 0.6, eau: 0.05 }]); f.avancer(200, { T: 20, vent: 0, pluie: 0, o2: 0.21 });
    const avant = f.etat; u.registre.changer('oxygene', 12);
    for (let i = 0; i < 90; i++) window.__univers.avancer(1 / 30);
    f.avancer(60, { T: 20, vent: 0, pluie: 0, o2: c.ciel.o2 }); return [avant, f.etat, c.ciel.o2];
  });
  verifier('l’oxygène de l’air baissé à 12 %, la flamme s’éteint', eteint[0] === 'flamme' && eteint[1] !== 'flamme' && eteint[2] === 0.12, JSON.stringify(eteint));
}
async function gazelle(nav) {
  const { page, A } = await surTerre(nav, { viewport: { width: 640, height: 400 } });
  await A(() => {
    const { u, vue, marcheur, gazelle } = window.__univers;
    vue.foyer = 'terre'; vue.D = 7; vue.lieu = { latitude: 7 * Math.PI / 180, longitude: 22 * Math.PI / 180 };
    marcheur.poser(vue.lieu);
    gazelle.naitre({ latitude: vue.lieu.latitude + 5e-7, longitude: vue.lieu.longitude + 5e-7 });
    for (let i = 0; i < 300 && Math.abs(u.heureSolaire(vue.lieu) - 10) > 0.3; i++) u.avancer(600);
  });
  await page.waitForFunction(() => { const { dessin } = window.__univers; const t = dessin.terrain; return dessin.gazelleVue && t.mesure.manque === 0 && t.partis.size === 0 && t.visibles.some((x) => x.n.l === 18); }, null, { timeout: 40000 });
  const lire = () => A(() => { const { gazelle: g, marcheur: m, vue, etat } = window.__univers; return { x: g.marche.lieu.longitude, m: m.lieu.longitude, coeur: g.coeur, panse: g.panse, v: vue.lieu.longitude, i: etat().incarne }; });
  verifier('temps arrêté, elle est là, posée sur le sol', await attendre(page, () => { const { gazelle: g, dessin } = window.__univers; return dessin.gazelle.objet.visible && !Number.isNaN(g.marche.y); }));
  await page.keyboard.press('p');
  await page.keyboard.press('g');
  await page.waitForFunction(() => !window.__univers.vue.route && window.__univers.vue.D < 5.5, null, { timeout: 20000 });
  verifier('laissée seule sur l’herbe, elle broute', await attendre(page, () => window.__univers.gazelle.occupation === 'broute'));
  const a = await lire();
  verifier('sa panse se remplit', await attendre(page, (p) => window.__univers.gazelle.panse > p + 0.005, a.panse));
  verifier('la touffe qu’elle broute raccourcit, à l’image aussi', await attendre(page, () => { const { u, dessin } = window.__univers; const t = dessin.verdure.herbes.objet.geometry.getAttribute('etre'); let n = 0; for (let i = 0; i < dessin.verdure.herbes.n; i++) if (t.getX(i) > 0.005) n++; return u.paturage.nombre > 0 && n > 0; }));
  verifier('un pré rasé repousse en un an', await A(() => {
    const { u, gazelle: g } = window.__univers;
    const l = g.marche.lieu;
    for (const t of u.paturage.autour(u, l, 4)) u.paturage.brouter(u, t, 9);
    const ras = u.paturage.etat(u, l).reste;
    const age = u.age;
    u.age += 1.5; u.paturage.avancer(u, 1e5);
    const haut = u.paturage.etat(u, l).reste;
    u.age = age;
    return ras < 0.17 && haut > 0.95;
  }));
  await page.keyboard.down('Shift');
  await page.keyboard.down('KeyD');
  verifier('Maj + D : elle court, son cœur accélère', await attendre(page, () => { const { gazelle: g } = window.__univers; return g.marche.etat === 'course' && g.coeur > 135; }));
  await page.keyboard.up('KeyD');
  await page.keyboard.up('Shift');
  const b = await lire();
  verifier('elle avance vers la droite, le Marcheur reste à sa place, le regard la suit', b.i === 'gazelle' && b.x > a.x && b.m === a.m && b.v > a.v);
  await attendre(page, () => window.__univers.gazelle.marche.etat === 'debout');
  await page.keyboard.press('Space');
  verifier('Espace : elle saute', await attendre(page, () => window.__univers.gazelle.marche.etat === 'air'));
  await attendre(page, () => window.__univers.gazelle.marche.auSol);
  // En Axiome : un cœur rouge vif, et rien d'autre de rouge.
  const rouges = async () => {
    const png = (await page.screenshot()).toString('base64');
    return page.evaluate(async (d) => { const i = new Image(); i.src = `data:image/png;base64,${d}`; await i.decode(); const c = document.createElement('canvas'); [c.width, c.height] = [i.width, i.height]; const x = c.getContext('2d'); x.drawImage(i, 0, 0); const p = x.getImageData(0, 0, c.width, c.height).data; let n = 0; for (let k = 0; k < p.length; k += 4) if (p[k] > 140 && p[k + 1] < 90 && p[k + 2] < 90) n++; return n; }, png);
  };
  // Panse pleine : elle ne cherche plus d'herbe et reste de profil.
  await A(() => { const { vue, gazelle: g } = window.__univers; vue.D = 2.6; g.panse = g.espece.panse; });
  await attendre(page, () => window.__univers.gazelle.marche.etat === 'debout');
  await A(() => { window.__univers.gazelle.marche.cap = 1.4; });
  await page.waitForTimeout(500);
  const habillee = await rouges();
  await page.keyboard.press('q');
  await attendre(page, () => window.__univers.vue.axiome > 0.99);
  const nue = await rouges();
  verifier('en Axiome, son cœur est rouge vif ; habillée, on ne le voit pas', nue > 60 && habillee < 5, `${habillee} puis ${nue} points`);
  await page.keyboard.press('Enter');
  verifier('l’œil des lois dit comment elle va, et nomme ses organes', await attendre(page, () => document.getElementById('lois').textContent.includes('Son cœur bat') && document.getElementById('noms').textContent.includes('panse')));
  await page.screenshot({ path: path.join(dossier, 'univers-gazelle.png') });
  await page.keyboard.press('Escape');
  await A(() => { window.__univers.gazelle.assoiffee = 9; });
  verifier('trop d’eau perdue : elle meurt, son cœur s’arrête', await attendre(page, () => { const { gazelle: g } = window.__univers; return g.mort === 'soif' && g.coeur === 0; }));
  await page.keyboard.press('Shift+G');
  verifier('Maj + G : une autre vient', await attendre(page, () => !window.__univers.gazelle.mort && window.__univers.gazelle.coeur > 90));
}

/** Sa tête : elle perçoit le Marcheur, se fige, fuit, se calme ; assoiffée, elle trouve l'eau et boit. */
async function tete(nav) {
  const { page, A } = await surTerre(nav, { viewport: { width: 640, height: 400 } });
  await A(() => {
    const { u, vue, marcheur, gazelle } = window.__univers;
    const l = { latitude: 7 * Math.PI / 180, longitude: 22 * Math.PI / 180 };
    vue.foyer = 'terre'; vue.D = 7; vue.lieu = l;
    gazelle.naitre(l);
    marcheur.poser({ latitude: l.latitude, longitude: l.longitude - 1.7e-6 });
    for (let i = 0; i < 300 && Math.abs(u.heureSolaire(l) - 10) > 0.3; i++) u.avancer(600);
  });
  await page.waitForFunction(() => { const t = window.__univers.dessin.terrain; return t.mesure.manque === 0 && t.partis.size === 0; }, null, { timeout: 60000 });
  await page.keyboard.press('p');
  await entrer(page);
  const est = (b) => attendre(page, (x) => window.__univers.gazelle.besoin === x, b);
  verifier('le Marcheur arrêté, elle broute', await est('faim'));
  await page.keyboard.down('KeyD');
  verifier('il marche vers elle : elle se fige, le regarde', await attendre(page, () => { const g = window.__univers.gazelle; return g.besoin === 'garde' && g.regard() !== null && g.marche.etat === 'debout'; }));
  await page.keyboard.up('KeyD');
  // En Axiome : le trait de ce qu'elle perçoit, et son nom.
  await A(() => window.__univers.vue.regarder(1));
  await page.keyboard.down('KeyD');
  verifier('en Axiome, un trait dit ce qu’elle perçoit', await attendre(page, () => window.__univers.vue.axiome > 0.9 && /elle le voit|l’entend/.test(document.getElementById('noms').textContent)));
  await page.screenshot({ path: path.join(dossier, 'univers-tete.png') });
  await page.keyboard.up('KeyD');
  await A(() => window.__univers.vue.regarder(0));
  const x = await A(() => window.__univers.gazelle.marche.lieu.longitude);
  await page.keyboard.down('Shift');
  await page.keyboard.down('KeyD');
  verifier('il court vers elle : elle fuit à l’opposé, le cœur emballé', (await est('peur')) && await attendre(page, (a) => { const g = window.__univers.gazelle; return g.marche.lieu.longitude > a + 5e-7 && g.coeur > 150; }, x));
  await page.keyboard.up('KeyD');
  await page.keyboard.up('Shift');
  await page.keyboard.press('r');
  verifier('assoiffée près d’une rivière, elle y va seule et boit', await A(() => {
    const { u, gazelle: g, vue } = window.__univers;
    for (let la = 5; la < 12; la += 0.13) for (let lo = 16; lo < 30; lo += 0.13) {
      const l = { latitude: la * Math.PI / 180, longitude: lo * Math.PI / 180 };
      const r = u.riviere(l);
      const d = r ? Math.hypot(r.e, r.n) : 0;
      if (d < 200 || d > 4000) continue;
      const k = (d - 5) / d / 6371000;
      const q = { latitude: l.latitude + r.n * k, longitude: l.longitude + (r.e * k) / Math.cos(l.latitude) };
      if (u.niveauEau(q) >= u.altitude(q)) continue;
      g.naitre(q); g.assoiffee = 1.3; vue.lieu = q; vue.D = 8;
      return true;
    }
    return false;
  }) && await attendre(page, () => window.__univers.gazelle.occupation === 'boit', null, 40000));
}

/** Le troupeau : chacune son corps, la peur qui passe de l'une à l'autre, des petits, et une autre qu'on devient d'un clic. */
async function troupeau(nav) {
  const { page, A } = await surTerre(nav, { viewport: { width: 640, height: 400 } });
  await A(() => {
    const { u, vue, marcheur, gazelle } = window.__univers;
    const l = { latitude: 7 * Math.PI / 180, longitude: 22 * Math.PI / 180 };
    vue.foyer = 'terre'; vue.D = 14; vue.lieu = l;
    gazelle.naitre(l);
    marcheur.poser({ latitude: l.latitude, longitude: l.longitude - 8e-6 });
    for (let i = 0; i < 300 && Math.abs(u.heureSolaire(l) - 10) > 0.3; i++) u.avancer(600);
  });
  await page.waitForFunction(() => { const t = window.__univers.dessin.terrain; return t.mesure.manque === 0 && t.partis.size === 0; }, null, { timeout: 60000 });
  await page.keyboard.press('p');
  verifier('elles sont plusieurs, chacune dessinée', await attendre(page, () => { const { troupeau: t, dessin } = window.__univers; return t.vivantes.length >= 10 && dessin.gazellesVues.length >= 4; }));
  await A(() => window.__univers.gazelle.alarmer(1.15, 1.6));
  verifier('une seule a peur : les autres fuient aussi', await attendre(page, () => { const { troupeau: t, gazelle: g } = window.__univers; return t.betes.filter((a) => a !== g && a.besoin === 'peur').length >= 3; }));
  // Trois ans, jour après jour.
  const ans = await A(() => { const { u, troupeau: t } = window.__univers; const n = t.vivantes.length; for (let k = 0; k < 1100; k++) { u.age += 1 / 365.25; t.avancer(u); } return { n, nes: t.naissances, morts: t.morts.faim + t.morts.soif + t.morts.age, passes: t.arrives - t.partis, v: t.vivantes.length, g: t.bilan().generation, pre: u.paturage.domaine.reste }; });
  verifier('trois ans : des petits sont nés, le compte est juste', ans.nes > 3 && ans.g > 1 && ans.v === 12 + ans.nes - ans.morts + ans.passes, JSON.stringify(ans));
  await page.keyboard.press('g');
  await page.waitForFunction(() => !window.__univers.vue.route && window.__univers.vue.D < 6, null, { timeout: 20000 });
  await A(() => { const { troupeau: t, gazelle: g } = window.__univers; const x = t.vivantes.find((a) => a !== g); const l = g.marche.lieu; x.marche.poser({ latitude: l.latitude, longitude: l.longitude + 2e-7 }); window.autre = x; });
  await page.keyboard.press('p');
  await attendre(page, () => window.__univers.dessin.gazellesVues.some((v) => v.bete === window.autre));
  await page.screenshot({ path: path.join(dossier, 'univers-troupeau.png') });
  const v = await A(() => { const x = window.__univers.dessin.gazellesVues.find((w) => w.bete === window.autre); return { x: x.x, y: x.y }; });
  await page.mouse.click(v.x, v.y);
  verifier('toucher une autre gazelle : on devient celle-là', await attendre(page, () => window.__univers.gazelle === window.autre && window.__univers.etat().incarne === 'gazelle'));
  await page.mouse.click(v.x, v.y, { button: 'right' });
  verifier('l’œil des lois dit son âge, sa lignée et son troupeau', await attendre(page, () => /génération|premières/.test(document.getElementById('lois').textContent) && /Elles sont \d+/.test(document.getElementById('lois').textContent)));
}

/** Aller ailleurs : un pouvoir, un toucher sur la Terre, et l'on y est ; puis à côté des gazelles. */
async function ailleurs(nav) {
  const { page, A } = await surTerre(nav, { ...devices['iPhone 13 landscape'], deviceScaleFactor: 1 });
  await auDesert(page, 7, 22); await entrer(page);
  const lui = () => A(() => { const l = window.__univers.marcheur.lieu; return [l.latitude, l.longitude]; });
  const avant = await lui();
  await page.tap('#b-pouvoirs'); await page.tap('#b-ailleurs');
  verifier('le globe s’ouvre, son corps s’endort', await attendre(page, () => { const { vue, corps } = window.__univers; return !vue.enRoute && vue.D > 1e7 && corps.etat === 'esprit'; }));
  verifier('le narrateur dit quoi faire', /Où aller/.test(await page.textContent('#sous')));
  await page.screenshot({ path: path.join(dossier, 'univers-ailleurs.png') });
  await page.touchscreen.tap(400, 235);
  verifier('un toucher sur la Terre : il est là-bas, dans son corps', await attendre(page, () => window.__univers.vue.dedans === 1 && window.__univers.corps.etat === 'marcheur') && angle(avant, await lui()) * 6371 > 500, `${(angle(avant, await lui()) * 6371).toFixed(0)} km`);
  await page.keyboard.press('j');
  verifier('la touche J fait de même', await attendre(page, () => { const { vue, dessin } = window.__univers; return !vue.enRoute && vue.D > 1e7 && !!dessin.gazelleVue; }));
  await A(() => { const { vue, gazelle } = window.__univers; vue.lieu = { ...gazelle.marche.lieu }; }); await page.waitForTimeout(600);
  const g = await A(() => { const { x, y } = window.__univers.dessin.gazelleVue; return [x, y]; });
  await page.touchscreen.tap(g[0], g[1]);
  const pres = await attendre(page, () => window.__univers.vue.dedans === 1 && window.__univers.corps.etat === 'marcheur');
  const d = angle(await lui(), await A(() => { const l = window.__univers.gazelle.marche.lieu; return [l.latitude, l.longitude]; })) * 6.371e6;
  verifier('toucher les gazelles : il arrive à quelques dizaines de mètres d’elles', pres && d > 15 && d < 200, `${d.toFixed(0)} m`);
  await A(() => window.__univers.corps.devenir('homme4'));
  verifier('humain, aucun pouvoir : on ne se déplace plus ainsi', await attendre(page, () => window.__univers.corps.etat === 'humain') && !(await page.locator('#b-pouvoirs').isVisible()));
}

/** La table de l'architecte, au doigt : le plan, la 3D, les étages, et l'essai au vent. */
async function architecte(nav) {
  const { page } = await surTerre(nav, { ...devices['iPhone 13 landscape'], deviceScaleFactor: 1 });
  const A = (f, x) => page.evaluate(f, x), shot = (n) => page.screenshot({ path: path.join(dossier, `univers-${n}.png`) });
  await auDesert(page, 7, 22); await entrer(page);
  const passer = (s) => A((n) => { for (let i = 0; i < n * 30; i++) window.__univers.avancer(1 / 30); }, s), fiche = () => page.textContent('#v-maison .dit');
  await page.tap('#b-pouvoirs'); await page.tap('#b-maison'); await passer(0.8); await shot('architecte');
  const T = await A(() => { const r = (s) => document.querySelector(`#v-maison ${s}`).getBoundingClientRect(), b = [...document.querySelectorAll('#v-maison button')].filter((x) => x.offsetParent).map((x) => x.getBoundingClientRect()); return { petit: Math.min(...b.map((x) => x.height)), dehors: b.filter((x) => x.right > innerWidth || x.bottom > innerHeight || x.left < 0 || x.top < 0).length, outils: r('.outils').right <= r('.vues').left + 1, vues: r('.vues').right <= r('.fiche').left + 1, large: innerWidth >= document.documentElement.scrollWidth }; });
  verifier('téléphone : outils, plan et fiche tiennent dans l’écran', T.petit >= 43 && !T.dehors && T.outils && T.vues && T.large, JSON.stringify(T));
  verifier('l’assistant compte la matière et dit le vent qu’elle supporte', /de brique/.test(await fiche()) && /km\/h/.test(await fiche()), await fiche());
  // Dessiner au doigt.
  await page.tap('#v-maison [data-volet=modeles]'); await passer(0.2); await shot('architecte-exemples'); await page.tap('#v-maison [data-modele=vide]'); await passer(0.8);
  const ou = (p) => A(([x, z]) => { const t = window.__univers.corps.architecte; return t.point([x, 0, z], t.axes()).slice(0, 2); }, p), plan = () => A(() => window.__univers.corps.architecte.dessin);
  const cdp = await page.context().newCDPSession(page), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const trait = async (a, b) => { const [x, y] = await ou(a), [X, Y] = await ou(b); await touch('touchStart', x, y); for (let i = 1; i <= 5; i++) await touch('touchMove', x + ((X - x) * i) / 5, y + ((Y - y) * i) / 5); await touch('touchEnd'); await passer(0.1); }, appui = async (a) => { const [x, y] = await ou(a); await touch('touchStart', x, y); await touch('touchEnd'); await passer(0.1); };
  await trait([-1.5, -1], [1.5, 1]); let P = await plan(); verifier('un trait fait une pièce de quatre murs, à la mesure du doigt', P.murs.length === 4 && P.murs.every((m) => [2, 3].includes(Math.round(Math.hypot(m.b[0] - m.a[0], m.b[1] - m.a[1]) * 100) / 100)), JSON.stringify(P.murs.map((m) => [m.a, m.b])));
  await page.tap('#v-maison [data-cadrer]'); await passer(1); await page.tap('#v-maison [data-outil=porte]'); await appui([0, 1]); await page.tap('#v-maison [data-outil=fenetre]'); await appui([1.5, 0]); await page.tap('#v-maison [data-outil=toit]'); await appui([0, 0]); await passer(0.6); P = await plan();
  verifier('une porte, une fenêtre et un toit se posent d’un appui', P.baies.map((b) => b.quoi).join() === 'porte,fenetre' && P.couverts[0]?.quoi === 'pente', JSON.stringify([P.baies, P.couverts])); await shot('architecte-dessin');
  await page.tap('#v-maison [data-volet=reglages]'); await passer(0.2); await shot('architecte-reglages'); await page.tap('#v-maison [data-matiere=bois]'); P = await plan(); verifier('la matière change tous les murs de l’étage', P.murs.every((m) => m.m === 'bois' && m.e === 0.15)); await page.tap('#v-maison [data-volet=reglages]');
  await page.tap('#v-maison [data-etage="1"]'); await appui([0, 0]); P = await plan(); verifier('à l’étage, les murs continuent et le toit monte', P.murs.length === 8 && P.couverts.some((c) => c.n === 0 && c.quoi === 'plancher') && P.couverts.some((c) => c.n === 1 && c.quoi === 'pente'), JSON.stringify(P.couverts));
  await page.tap('#v-maison [data-vue=volume]'); await passer(1); await shot('architecte-volume'); await page.tap('#v-maison [data-annuler]'); P = await plan(); verifier('annuler revient d’un pas', P.murs.length === 4);
  // Essayer : une pièce de six mètres, sans toit : ses murs sont trop longs pour leur épaisseur.
  await page.tap('#v-maison [data-volet=modeles]'); await page.tap('#v-maison [data-modele=vide]'); await passer(0.8); await page.tap('#v-maison [data-vue=plan]'); await passer(0.8); await page.tap('#v-maison [data-outil=piece]'); await A(() => { const t = window.__univers.corps.architecte; t.k = 34; t.vise = null; }); await trait([-3, -1], [3, 1]);
  await page.tap('#v-maison [data-volet=reglages]'); await passer(0.1); await page.tap('#v-maison [data-matiere=pierre]'); for (let i = 0; i < 4; i++) await page.tap('#v-maison [data-epais="-1"]'); await page.tap('#v-maison [data-volet=reglages]'); await passer(0.6);
  const prevu = +(/(\d+) km\/h/.exec(await page.textContent('#v-maison .dit output')) ?? [])[1]; await page.tap('#v-maison [data-essayer]'); await passer(1); for (let i = 0; i < 40 && !(await A(() => window.__univers.corps.architecte.essai?.b.tombe)); i++) await passer(0.25); const vrai = await A(() => window.__univers.corps.architecte.essai?.max * 3.6); await passer(0.5); await shot('architecte-essai');
  verifier('à l’essai, des murs trop longs cèdent au vent annoncé', vrai > prevu * 0.8 && vrai < prevu * 1.3, `${prevu} / ${vrai}`); await passer(7);
}
/** Le Marcheur pose un bâtiment d'un coup, l'habite, puis lui ôte ses appuis. */
async function batir(nav) {
  const { page } = await surTerre(nav, { ...devices['iPhone 13 landscape'], deviceScaleFactor: 1 });
  const A = (f, x) => page.evaluate(f, x), shot = (n) => page.screenshot({ path: path.join(dossier, `univers-${n}.png`) });
  await auDesert(page, 7, 22); await entrer(page);
  const passer = (s) => A((n) => { for (let i = 0; i < n * 30; i++) window.__univers.avancer(1 / 30); }, s), nom = () => page.getAttribute('#b-prendre', 'aria-label'), dit = () => page.textContent('#sous');
  await A(() => window.__univers.corps.architecturer()); await passer(0.3); await page.tap('#v-maison [data-volet=modeles]'); await page.tap('#v-maison [data-modele="2"]'); await passer(1); await page.tap('#v-maison [data-poser]'); await passer(0.8); verifier('le plan est devant lui, en traits', await nom() === 'Bâtir ici', await nom()); await shot('maison-plan'); await page.tap('#b-prendre'); await passer(2.6); await shot('maison');
  const E = () => A(() => { const [e] = window.__univers.corps.edifices.la; return e && { fini: e.fini, tombe: e.b.tombe, pans: e.b.la.pan.reduce((a, b) => a + b, 0), corps: e.b.corps.length, calme: e.b.calme }; });
  verifier('elle est là, et tient', (await E())?.fini && !(await E()).tombe, `${JSON.stringify(await E())} ${await dit()}`);
  const aller = (a, b, l, y = 0.5) => A(([a, b, l, y]) => { const c = window.__univers.corps, [e] = c.edifices.la, q = c.prise, [x, z] = c.edifices.monde(e, a, b); q.x = x; q.z = z; q.y = Math.max(c.fond(x, z), c.edifices.dessus(x, z, e.y + y) ?? -1e9); q.vx = q.vz = q.vy = 0; q.milieu = 'sol'; q.cap = c.regard.lacet = e.cap + l; }, [a, b, l, y]);
  const marcher = (s) => A((s) => { const c = window.__univers.corps, [e] = c.edifices.la; c.touches.add('KeyW'); for (let i = 0; i < s * 30; i++) window.__univers.avancer(1 / 30); c.touches.delete('KeyW'); const [a, b] = c.edifices.dedans(e, c.prise.x, c.prise.z); return { a, b, y: c.prise.y - e.y }; }, s);
  await aller(-1, 4.2, Math.PI / 2); let ici = await marcher(2.2); verifier('il entre par la porte', ici.b < 2 && Math.abs(ici.y) < 0.05, JSON.stringify(ici)); await passer(0.8); await shot('dedans'); verifier('dedans, il est à l’abri', await A(() => window.__univers.corps.abri > 0.7), await A(() => window.__univers.corps.abri));
  await aller(0.5, 4.2, Math.PI / 2); ici = await marcher(2.2); verifier('mais pas à travers le mur', ici.b > 2.6, JSON.stringify(ici));
  await aller(-2.05, -1.75, 0); ici = await marcher(3.2); verifier('l’escalier mène à l’étage', ici.y > 2.3, JSON.stringify(ici)); await passer(0.6); await shot('etage');
  // Le pic descelle le mur ; le bas parti, le haut suit.
  await aller(0, 4, Math.PI / 2); const coup = await A(() => { const c = window.__univers.corps, [e] = c.edifices.la; const [x, z] = c.edifices.monde(e, -0.2, 2.5); let n = 0; while (!e.b.tombe && n < 40) { c.cogner(x, e.y + 0.8, z, 60 * 30 * 3); n++; } return n; }); verifier('au pic, un mur de pierre se descelle en plusieurs coups', coup > 2 && coup < 40, coup);
  await A(() => { const c = window.__univers.corps, [e] = c.edifices.la; for (const p of e.b.pans) if (p.n === 0 && p.rang < 2 && p.z > 2) c.edifices.frapper(...(([x, z]) => [x, e.y + (p.y0 + p.y1) / 2, z])(c.edifices.monde(e, p.x, p.z)), 1e7); }); await passer(0.7); await shot('maison-chute'); await passer(6); await shot('maison-ruine');
  const R = await E(), bas = await A(() => { const [e] = window.__univers.corps.edifices.la; return Math.min(...e.b.corps.map((c) => c.p[1] - e.b.t.sol(c.p[0], c.p[2]))); }); verifier('sans son mur, ce qu’il portait s’effondre, et le sol l’arrête', R.corps > 15 && R.calme && bas > -0.05, `${JSON.stringify(R)} ${bas}`);
  // Une autre, à côté : on creuse sous son mur, il descend, et elle s'ouvre.
  const sape = await A(() => { const c = window.__univers.corps, E = c.edifices, [e] = E.la, q = c.prise, [x, z] = E.monde(e, 0, 16); q.x = x; q.z = z; q.y = c.fond(x, z); q.vx = q.vz = 0; for (let i = 0; i < 30; i++) window.__univers.avancer(1 / 30); E.montrer(JSON.parse(JSON.stringify(e.plan))); for (let i = 0; i < 5; i++) window.__univers.avancer(1 / 30); c.offre.faire(); for (let i = 0; i < 90; i++) window.__univers.avancer(1 / 30); const o = E.la[1]; if (!o) return null; const avant = o.b.tombe, p = o.b.pieds.filter((k) => k.z > 2); for (const k of p) for (const d of [-0.35, 0, 0.35]) { const [X, Z] = E.monde(o, k.x, k.z + d); for (let n = 0; n < 7; n++) c.ouvrir(X, c.fond(X, Z), Z, 2e4, 0.35); } const trou = Math.min(...p.map((k) => c.fond(...E.monde(o, k.x, k.z)) - o.y)); for (let i = 0; i < 240; i++) window.__univers.avancer(1 / 30); return { avant, trou, tombe: o.b.tombe, corps: o.b.corps.length, calme: o.b.calme }; });
  verifier('creuser sous un mur le fait tomber', sape && !sape.avant && sape.trou < -0.4 && sape.tombe && sape.corps > 5, JSON.stringify(sape)); await shot('maison-sape');
}
/** Un humain bâtit : la matière vient de son sac, de son coffre et de la terre qu'il a sortie. */
async function chantier(nav) {
  const { page } = await surTerre(nav, { ...devices['iPhone 13 landscape'], deviceScaleFactor: 1 });
  const A = (f, x) => page.evaluate(f, x), shot = (n) => page.screenshot({ path: path.join(dossier, `univers-${n}.png`) });
  await auDesert(page, 7, 22); await entrer(page);
  const passer = (s) => A((n) => { for (let i = 0; i < n * 30; i++) window.__univers.avancer(1 / 30); }, s), nom = () => page.getAttribute('#b-prendre', 'aria-label'), dit = () => page.textContent('#sous');
  await A(() => window.__univers.corps.devenir('homme4')); await passer(2); await A(() => window.__univers.corps.architecturer()); await passer(0.2); verifier('sans établi, un humain ne trace rien', /établi/.test(await dit()), await dit());
  const PLAN = { nom: 'un abri', H: 2.5, large: 0.3, fond: 0.2, murs: [[[-1, -1], [1, -1]], [[1, -1], [1, 1]], [[1, 1], [-1, 1]], [[-1, 1], [-1, -1]]].map(([a, b]) => ({ a, b, n: 0, m: 'terre', e: 0.3 })), baies: [{ x: 0, z: 1, n: 0, quoi: 'porte', linteau: true }], couverts: [{ x0: -1, x1: 1, z0: -1, z1: 1, n: 0, quoi: 'terrasse', entrait: true }], escaliers: [] };
  await A((d) => { const c = window.__univers.corps; c.edifices.montrer(d); }, PLAN); await passer(0.6); await page.tap('#b-prendre'); await passer(0.5); const demande = await dit(); verifier('le chantier dit ce qu’il lui faut', /de terre/.test(demande) && /de pierre/.test(demande) && !(await A(() => window.__univers.corps.edifices.la[0].fini)), demande);
  const kg = () => A(() => { const c = window.__univers.corps, [e] = c.edifices.la; return { reste: Object.values(c.edifices.manque(e)).reduce((a, b) => a + b, 0), masse: e.b.masse, stock: Object.values(e.stock).reduce((a, b) => a + b, 0), tas: c.puiser(c.prise.x, c.prise.z, 'terre', 1e9, false, true), pose: e.b.la.pan.reduce((a, b) => a + b, 0) }; });
  // Un tas de terre à côté, du bois et des pierres dans un coffre.
  await A(() => { const c = window.__univers.corps, q = c.prise, X = q.x - 3, Z = q.z + 1; c.verser(X, Z, { m: 'limon', V: 9 }); const o = c.ateliers.ouvrir('coffre', q.x - 1.5, q.z - 1.5, 0); for (const [s, n] of o.c.plan.besoin) o.c.mis.set(s, n); { c.ateliers.achever(o); o.coffre.contenu.set('pierre', 4000); o.coffre.contenu.set('buche', 60); o.coffre.contenu.set('planche', 200); } window.__o = o.c.fini; }); await passer(2);
  const k0 = await kg(); verifier('la terre remuée à côté compte', k0.tas > 5000 && await A(() => window.__o), JSON.stringify(k0)); verifier('il peut commencer', /^Continuer/.test(await nom()), await nom());
  await page.tap('#b-prendre'); await passer(6); await shot('chantier-debut'); const k1 = await kg(); verifier('il pose, assise par assise', k1.reste < k0.reste - 100 && k1.reste > 0, JSON.stringify(k1));
  for (let i = 0; i < 14 && !(await A(() => window.__univers.corps.edifices.la[0].fini)); i++) { await A(() => { const c = window.__univers.corps; for (let i = 0; i < 300; i++) { if (!c.prise.action) c.offre?.faire(); window.__univers.avancer(1 / 30); } c.vie.manque = 0; }); if (i === 5) await shot('chantier'); }
  const k2 = await kg(); verifier('l’abri est fini, et tient seul', await A(() => { const [e] = window.__univers.corps.edifices.la; return e.fini && !e.b.tombe; }), `${JSON.stringify(k2)} ${await dit()}`); verifier('la terre du mur vient du tas', k0.tas - k2.tas > 4000, `${k0.tas} → ${k2.tas}`); await passer(2); await shot('abri');
}

/** L'établi se bâtit pièce par pièce, et permet ce que les mains seules ne permettent pas ; l'inventaire montre et propose. */
async function formes(nav) {
  const { page } = await surTerre(nav, { ...devices['iPhone 13 landscape'], deviceScaleFactor: 1 });
  const A = (f, x) => page.evaluate(f, x), shot = (n) => page.screenshot({ path: path.join(dossier, `univers-${n}.png`) });
  await auDesert(page, 7, 22); await entrer(page);
  const passer = (s) => A((n) => { for (let i = 0; i < n * 30; i++) window.__univers.avancer(1 / 30); }, s), nom = () => page.getAttribute('#b-prendre', 'aria-label'), dit = () => page.textContent('#sous');
  // --- La table : le Marcheur l'ouvre où il veut ---
  await page.tap('#b-pouvoirs'); await page.tap('#b-table'); await passer(0.8); await shot('table');
  const T = await A(() => { const r = (s) => document.querySelector(`#v-table ${s}`).getBoundingClientRect(), b = [...document.querySelectorAll('#v-table button')].filter((x) => x.offsetParent).map((x) => x.getBoundingClientRect()); return { petit: Math.min(...b.map((x) => x.height)), dehors: b.filter((x) => x.right > innerWidth || x.bottom > innerHeight || x.left < 0 || x.top < 0).length, outils: r('.outils').bottom <= innerHeight, vues: r('.vues').right <= r('.fiche').left + 1, large: document.documentElement.scrollWidth <= innerWidth }; });
  verifier('téléphone : outils, feuille et fiche tiennent dans l’écran', T.petit >= 43 && !T.dehors && T.outils && T.vues && T.large, JSON.stringify(T));
  verifier('l’assistant compte les pièces et dit ce qu’elle porte', /bâtons/.test(await page.textContent('#v-table .dit')) && /Porte jusqu’à \d+ kg/.test(await page.textContent('#v-table .dit output')), await page.textContent('#v-table .dit'));
  // Dessiner au doigt : une feuille blanche, un cadre de face, ses traverses, un plancher.
  await page.tap('#v-table [data-modeles]'); await passer(0.2); await shot('table-exemples'); await page.tap('#v-table [data-modele=vide]'); await passer(0.6);
  const ou = (p) => A((q) => { const t = window.__univers.corps.table, [x, y] = t.point(q); return [x, y]; }, p), pieces = () => A(() => window.__univers.corps.table.dessin.pieces.length);
  const cdp = await page.context().newCDPSession(page), touch = (type, x, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x, y }] });
  const trait = async (a, b) => { const [x, y] = await ou(a), [X, Y] = await ou(b); await touch('touchStart', x, y); for (let i = 1; i <= 5; i++) await touch('touchMove', x + ((X - x) * i) / 5, y + ((Y - y) * i) / 5); await touch('touchEnd'); await passer(0.1); };
  const appui = async (a) => { const [x, y] = await ou(a); await touch('touchStart', x, y); await touch('touchEnd'); await passer(0.1); };
  await trait([-0.2, 0, 0.2], [-0.2, 0.45, 0.2]); verifier('un trait de face fait les deux côtés', await pieces() === 2, await pieces());
  await trait([0.2, 0, 0.2], [0.2, 0.45, 0.2]); await trait([-0.2, 0.45, 0.2], [0.2, 0.45, 0.2]); for (const x of [-0.2, 0.2]) await appui([x, 0.45, 0.2]);
  verifier('un appui sur un point relie les deux côtés', await pieces() === 8, await pieces());
  await page.tap('#v-table [data-outil=planche]'); await trait([-0.2, 0.45, 0.2], [0.2, 0.45, 0.2]); await passer(0.8);
  verifier('le plancher va d’un côté à l’autre', await A(() => window.__univers.corps.table.dessin.pieces.some((p) => p.c !== undefined))); await shot('table-dessin');
  await page.tap('#v-table [data-vue=volume]'); await passer(0.8); await shot('table-volume');
  await page.tap('#v-table [data-annuler]'); verifier('annuler revient d’un pas', await pieces() === 8); await passer(0.4);
  await page.tap('#v-table [data-vue=face]'); await passer(0.8); await page.tap('#v-table [data-outil=gomme]'); await appui([0.2, 0.2, 0.2]); verifier('la gomme ôte la pièce et sa jumelle', await pieces() === 6, await pieces());
  // Le pont, et ce qui arrive sans ses diagonales.
  await page.tap('#v-table [data-modeles]'); await page.tap('#v-table [data-modele="1"]'); await passer(1); await shot('table-pont');
  const pont = await page.textContent('#v-table .dit output'); await page.tap('#v-table [data-essayer]'); await passer(2); await shot('essai'); for (let i = 0; i < 30 && !(await A(() => window.__univers.corps.table.essai?.t.tombe)); i++) await passer(0.5); await passer(0.35); await shot('essai-chute'); await passer(9);
  const [dite, vraie] = [+/(\d+)/.exec(pont)[1], +(/sous (\d+)/.exec(await page.textContent('#v-table .dit output')) ?? [])[1]];
  verifier('à l’essai, il cède près de ce que l’assistant avait dit', vraie > dite * 0.75 && vraie < dite * 1.35, `${pont} / ${vraie}`);
  // --- Le Marcheur pose tout d'un coup ---
  await page.tap('#v-table [data-poser]'); await passer(0.8); verifier('le plan est devant lui, en traits', await A(() => !!window.__univers.corps.structures.fantome?.f) && await nom() === 'Bâtir ici', await nom()); await shot('plan-au-sol');
  await page.tap('#b-prendre'); await passer(2.5); await shot('pont');
  const S = () => A(() => window.__univers.corps.structures.la.map((f) => ({ debout: f.t.barres.filter((b) => !b.libre).length, tombe: f.t.tombe, fini: f.fini })));
  verifier('il est là, et tient', (await S())[0].fini && !(await S())[0].tombe, JSON.stringify(await S()));
  // Le traverser.
  const passe = await A(() => { const c = window.__univers.corps, [f] = c.structures.la, q = c.prise, [u, v] = [Math.cos(f.cap), -Math.sin(f.cap)]; q.x = f.x - u * 2.2; q.z = f.z - v * 2.2; q.y = c.place3.sol(q.x, q.z); q.vx = q.vz = 0; q.cap = c.regard.lacet = f.cap; c.touches.add('KeyW'); let haut = 0, n = 0; for (let i = 0; i < 150; i++) { window.__univers.avancer(1 / 30); const d = (q.x - f.x) * u + (q.z - f.z) * v; if (Math.abs(d) < 1.2) { n++; haut += q.y - f.y; } if (d > 0 && !c.vuPont) c.vuPont = 1; if (d > 1.9) break; } c.touches.delete('KeyW'); return { haut: haut / n, d: (q.x - f.x) * u + (q.z - f.z) * v, tombe: f.t.tombe }; });
  verifier('on marche dessus, d’un bout à l’autre', passe.haut > 0.3 && passe.haut < 0.36 && passe.d > 1.5 && !passe.tombe, JSON.stringify(passe));
  await A(() => { const c = window.__univers.corps, [f] = c.structures.la, q = c.prise; q.x = f.x; q.z = f.z; q.y = f.y + 0.34; q.vx = q.vz = 0; q.milieu = 'sol'; c.regard.lacet = f.cap - 0.9; }); await passer(1.2); await shot('sur-le-pont');
  // On lui ôte ses diagonales : la charge passe aux voisines, et tout se couche.
  const chute = await A(() => { const c = window.__univers.corps, [f] = c.structures.la, N = f.d.noeuds, q = c.prise; for (let i = f.t.barres.length - 1; i >= 0; i--) { const s = f.t.barres[i].s, [a, b] = [N[s[0]], N[s[s.length - 1]]]; if (Math.abs(a[1] - b[1]) > 0.5 && a[0] !== b[0]) f.t.barres.splice(i, 1); } f.t.reprendre(); const y0 = q.y; let t = 0; while (!f.t.tombe && t < 8) { window.__univers.avancer(1 / 30); t += 1 / 30; } return { t, tombe: f.t.tombe, y0 }; });
  verifier('sans diagonales, il s’effondre sous lui', chute.tombe, JSON.stringify(chute)); await passer(0.3); await shot('effondrement'); await passer(4); await shot('decombres');
  const fin = await A(() => { const [f] = window.__univers.corps.structures.la, c = window.__univers.corps; return { calme: f.t.calme, repos: f.t.repos, sous: Math.min(...f.t.barres.filter((b) => b.libre).flatMap((b) => b.s).map((i) => { const [x, z] = c.structures.monde(f, f.t.noeuds[i].p[0], f.t.noeuds[i].p[2]); return f.y + f.t.noeuds[i].p[1] - c.fond(x, z); })), pieds: c.prise.y - f.y, sol: c.fond(c.prise.x, c.prise.z) - f.y }; });
  verifier('tout finit par terre, et le sol l’arrête', fin.calme && fin.sous > -0.12 && fin.pieds < 0.3, JSON.stringify(fin));
  // --- Un enfant se hisse sur un siège d'adulte, et en redescend ---
  await A(() => { const c = window.__univers.corps, q = c.prise; q.x += 9; q.y = c.fond(q.x, q.z); c.dessiner(); }); await page.tap('#v-table [data-modeles]'); await page.tap('#v-table [data-modele="0"]'); await passer(0.3); await page.tap('#v-table [data-poser]'); await passer(0.4); await A(() => window.__univers.corps.devenir('enfant')); await passer(0.4); await A(() => { const c = window.__univers.corps; c.structures.poser(true, 9.81); });
  await passer(1.6); await A(() => { const c = window.__univers.corps, f = c.structures.la.at(-1), q = c.prise; q.x = f.x + 0.6 * Math.sin(f.cap); q.z = f.z + 0.6 * Math.cos(f.cap); q.y = c.fond(q.x, q.z); c.siege()?.faire(); }); await passer(2.8); await shot('enfant-assis');
  const petit = await A(() => { const c = window.__univers.corps, f = c.structures.la.at(-1), { e, f: g } = c.etre(c.personne), v = g.groupe.position.clone().set(...e.ou('pelvis')).applyQuaternion(g.groupe.quaternion).add(g.groupe.position); return { haut: v.y - f.y, loin: Math.hypot(v.x - f.x, v.z - f.z), assis: c.gestes.assise }; });
  verifier('un enfant s’y hisse, assis sur le siège', petit.assis === 'siege' && petit.haut > 0.48 && petit.haut < 0.64 && petit.loin < 0.16, JSON.stringify(petit));
  await A(() => { window.__univers.corps.prise.posture = 'debout'; }); await passer(2.2); const pied = await A(() => { const { prise: q, fond } = window.__univers.corps; return q.y - window.__univers.corps.fond(q.x, q.z); }); verifier('et redescend devant, sur le sol', Math.abs(pied) < 0.03, pied);
}
async function tabouret(nav) {
  const { page } = await surTerre(nav, { ...devices['iPhone 13 landscape'], deviceScaleFactor: 1 });
  const A = (f, x) => page.evaluate(f, x), shot = (n) => page.screenshot({ path: path.join(dossier, `univers-${n}.png`) });
  await auDesert(page, 7, 22); await entrer(page);
  const passer = (s) => A((n) => { for (let i = 0; i < n * 30; i++) window.__univers.avancer(1 / 30); }, s), nom = () => page.getAttribute('#b-prendre', 'aria-label'), dit = () => page.textContent('#sous');
  // --- L'humain : à l'établi, pièce par pièce ---
  await A(() => { const c = window.__univers.corps, q = c.prise; q.x += 9; q.y = c.fond(q.x, q.z); c.devenir('homme4'); }); await passer(1.5);
  await A(() => window.__univers.corps.dessiner()); verifier('sans établi, un humain ne dessine pas', await A(() => document.querySelector('#v-table').hidden));
  const mettre = (o) => A((q) => { const { sac } = window.__univers.corps; for (const [s, n] of Object.entries(q)) sac.mettre(s, n, 0.9); }, o);
  await mettre({ baton: 4, corde: 2, buche: 3 }); await page.tap('#b-sac'); for (const x of ['buche', 'baton', 'corde']) await page.tap(`#v-sac [data-sorte=${x}]`); await page.tap('#v-sac [data-user=assembler]'); await passer(17);
  await page.tap('#b-prendre'); await page.tap('#v-sac [data-genre=table]'); await passer(0.4); await page.tap('#v-table [data-modeles]'); await page.tap('#v-table [data-modele="0"]'); await passer(0.7); await shot('table-humain');
  const tient = () => A(() => { const b = [...document.querySelectorAll('#v-table button')].filter((x) => x.offsetParent).map((x) => x.getBoundingClientRect()), z = window.__univers.corps.table.zone; return { petit: Math.min(...b.map((x) => x.height)), dehors: b.filter((x) => x.right > innerWidth + 1 || x.bottom > innerHeight + 1 || x.left < -1 || x.top < -1).length, zone: Math.min(z.l, z.h) }; });
  for (const [n, width, height] of [['debout', 390, 844], ['ordinateur', 1366, 768]]) { await page.setViewportSize({ width, height }); await passer(0.2); await page.tap('#v-table [data-cadrer]'); await passer(0.8); await shot(`table-${n}`); const r = await tient(); verifier(`${n} : la table tient dans l’écran`, !r.dehors && r.petit >= 43 && r.zone > 180, JSON.stringify(r)); }
  await page.setViewportSize({ width: 750, height: 342 }); await passer(0.4);
  const faut = await A(() => { const { sac } = window.__univers.corps; return [...document.querySelectorAll('#v-table li')].map((l) => [l.textContent, 'manque' in l.dataset]).concat([[sac.nombre('baton'), 0]]); }); verifier('la fiche dit ce qui lui manque', faut.slice(0, -1).every(([, m]) => m), JSON.stringify(faut));
  await page.tap('#v-table [data-poser]'); await A(() => { const c = window.__univers.corps; c.regard.lacet += 2.4; }); await passer(0.7); await mettre({ baton: 3, corde: 4 }); await page.tap('#b-prendre'); await passer(4); await A(() => { const { regard: r, prise: p } = window.__univers.corps; r.lacet = p.cap + 1.9; r.leve = -0.45; }); await passer(0.6); await shot('montage'); await passer(12);
  verifier('il monte ce qu’il a, puis on sait ce qui manque', /^Il manque/.test(await nom()) && await A(() => { const c = window.__univers.corps, f = c.structures.la.at(-1); return f.mis.size > 2 && !f.fini && c.sac.nombre('baton') === 0; }), await nom()); await shot('etais');
  await mettre({ baton: 6, planche: 3, corde: 4 }); await passer(0.3); verifier('revenu avec le reste, il continue', /^Continuer/.test(await nom()), await nom()); await page.tap('#b-prendre'); await passer(18); await shot('tabouret');
  verifier('le tabouret est fini, et tient seul', await A(() => { const f = window.__univers.corps.structures.la.at(-1); return f.fini && !f.t.tombe && f.t.debout; }));
  await A(() => { const c = window.__univers.corps, f = c.structures.la.at(-1), q = c.prise; c.sac.contenu.clear(); q.x = f.x + 0.6 * Math.sin(f.cap); q.z = f.z + 0.6 * Math.cos(f.cap); q.y = c.fond(q.x, q.z); c.regard.lacet = f.cap - 1.2; }); await passer(0.6);
  verifier('sa main propose de s’asseoir', await nom() === 'S’asseoir', await nom()); await page.tap('#b-prendre'); await passer(0.8); await shot('s-assoit'); await passer(2); await A(() => { const c = window.__univers.corps; c.regard.lacet = c.prise.cap + 2.2; }); await passer(0.7); await shot('assis');
  const pose = await A(() => { const c = window.__univers.corps, f = c.structures.la.at(-1), { e } = c.etre(c.personne), { f: corps } = c.etre(c.personne), b = e.ou('pelvis'), v = corps.groupe.position.clone().set(...b).applyQuaternion(corps.groupe.quaternion), x = c.prise.x + v.x, z = c.prise.z + v.z; return { loin: Math.hypot(x - f.x, z - f.z), haut: c.prise.y + c.souleve + b[1] - f.y, tient: !f.t.tombe }; });
  verifier('assis dessus, son bassin est sur le siège', pose.loin < 0.16 && pose.haut > 0.5 && pose.haut < 0.66 && pose.tient, JSON.stringify(pose));
  // Un pied coupé.
  await A(() => { const f = window.__univers.corps.structures.la.at(-1); for (let i = 0; i < 2; i++) f.t.frapper([f.d.noeuds[i * 2][0], 0.07, f.d.noeuds[i * 2][2]], 1.5); }); await passer(0.5); await shot('chute'); await passer(3); await shot('par-terre');
  verifier('pieds coupés, il finit par terre avec lui', await A(() => { const c = window.__univers.corps, f = c.structures.la.at(-1); return f.t.tombe && c.gestes.assise === 'assis' && !c.vie.mort; }));
  await A(() => { const c = window.__univers.corps; c.prise.posture = 'debout'; }); await passer(3); const n = await nom(); verifier('ses morceaux se ramassent', /^Prendre/.test(n ?? ''), n);
  await page.tap('#b-prendre'); await passer(2.2); verifier('et vont dans le sac', await A(() => [...window.__univers.corps.sac.contenu.values()].reduce((a, b) => a + b, 0) === 1));
}
async function etabli(nav) {
  const { page } = await surTerre(nav, { ...devices['iPhone 13 landscape'], deviceScaleFactor: 1 });
  const A = (f, x) => page.evaluate(f, x), shot = (n) => page.screenshot({ path: path.join(dossier, `univers-${n}.png`) });
  await auDesert(page, 7, 22); await entrer(page);
  const passer = (s) => A((n) => { for (let i = 0; i < n * 30; i++) window.__univers.avancer(1 / 30); }, s), nom = () => page.getAttribute('#b-prendre', 'aria-label');
  const mettre = (o) => A((q) => { const { sac } = window.__univers.corps; for (const [s, n] of Object.entries(q)) sac.mettre(s, n, 0.9); }, o), sac = () => A(() => Object.fromEntries(window.__univers.corps.sac.contenu));
  const choisir = async (...l) => { await page.tap('#b-sac'); for (const x of l) await page.tap(`#v-sac [data-sorte=${x}]`); };
  await A(() => window.__univers.corps.devenir('homme4')); await passer(1.5);
  // L'inventaire : une fiche, l'objet en grand, et ce qui est possible.
  await mettre({ pierre: 2, fibre: 2, bois: 1 }); await page.tap('#b-sac'); await passer(0.2);
  const tient = await A(() => { const r = (s) => document.querySelector(s).getBoundingClientRect(), [g, f, v] = ['.grille', '.fiche', '.vue'].map((s) => r(`#v-sac ${s}`)); return { ordre: g.right <= f.left && f.right <= v.left + 1, dans: v.right <= innerWidth && f.bottom <= innerHeight, cote: r('#v-sac .case').width, large: document.documentElement.scrollWidth <= innerWidth }; });
  verifier('téléphone : grille, fiche et objet côte à côte, sans rien qui dépasse', tient.ordre && tient.dans && tient.large && tient.cote >= 44, JSON.stringify(tient));
  const idees = () => A(() => [...document.querySelectorAll('#v-sac [data-idee]')].map((b) => b.getAttribute('aria-label')));
  verifier('il propose ce que ce sac permet, et rien d’autre', JSON.stringify((await idees()).sort()) === JSON.stringify(['Tailler la pierre', 'Tordre une corde']), JSON.stringify(await idees()));
  await page.tap('#v-sac [data-idee=fibre]');
  verifier('toucher une idée choisit les matières', await page.getAttribute('#v-sac [data-sorte=fibre]', 'aria-pressed') === 'true' && await page.getAttribute('#v-sac [data-user=assembler]', 'aria-label') === 'Tordre une corde');
  verifier('la fiche dit ses propriétés, l’objet se voit en grand', await page.locator('#v-sac .jauges div').count() >= 2 && await A(() => { const t = document.querySelector('#v-sac canvas'), d = t.getContext('2d').getImageData(0, 0, t.width, t.height).data; let n = 0; for (let i = 3; i < d.length; i += 4) if (d[i]) n++; return n / (t.width * t.height) > 0.03; }));
  await shot('inventaire'); await page.tap('#b-sac');
  // Bâtir, en deux voyages.
  await A(() => { const { sac: s } = window.__univers.corps; s.contenu.clear(); }); await mettre({ baton: 3, corde: 2, buche: 1 });
  await choisir('buche', 'baton', 'corde'); await shot('plan');
  verifier('trois matières : un établi, et ce qu’il demande', await page.getAttribute('#v-sac [data-user=assembler]', 'aria-label') === 'Un établi' && /3 \/ 4/.test(await page.textContent('#v-sac .jauges')), await page.textContent('#v-sac .fiche'));
  await page.tap('#v-sac [data-user=assembler]'); await passer(4.2); await shot('chantier'); await passer(8);
  verifier('il pose ce qu’il a, puis on sait ce qui manque', JSON.stringify(await sac()) === '{}' && await nom() === 'Il manque un bâton taillé et 2 bûches', JSON.stringify([await sac(), await nom()]));
  await mettre({ baton: 1, buche: 2 }); await passer(0.3);
  verifier('revenu avec le reste, il continue', await nom() === 'Continuer l’établi', await nom()); await page.tap('#b-prendre'); await passer(8);
  verifier('l’établi est fini, debout sur le sol', await A(() => { const { corps: c } = window.__univers, [o] = c.ateliers.la, h = o.y + 0.82 - c.fond(o.x, o.z); return o.c.fini && h > 0.7 && h < 1.3; }));
  verifier('sa main propose d’y travailler', await nom() === 'Travailler à l’établi', await nom()); await shot('etabli');
  const bute = await A(() => { const { corps: c } = window.__univers, q = c.prise, [o] = c.ateliers.la, a = Math.atan2(q.z - o.z, o.x - q.x); c.regard.lacet = a; c.touches.add('KeyW'); for (let i = 0; i < 60; i++) window.__univers.avancer(1 / 30); c.touches.delete('KeyW'); return Math.hypot(q.x - o.x, q.z - o.z); });
  verifier('on ne le traverse pas', bute > 0.35 && bute < 0.8, bute);
  // Ce qu'il permet.
  await mettre({ buche: 1, taillant: 2, pierre: 1, baton: 1, corde: 1 }); await passer(0.3); await page.tap('#b-prendre'); await page.tap('#v-sac [data-sorte=buche]'); await page.tap('#v-sac [data-sorte=taillant]'); await shot('a-l-etabli');
  verifier('là, une bûche se fend en planches', await page.getAttribute('#v-sac [data-user=assembler]', 'aria-label') === 'Fendre des planches'); await page.tap('#v-sac [data-user=assembler]'); await passer(5.2);
  await choisir('taillant', 'pierre'); await page.tap('#v-sac [data-user=assembler]'); await passer(5.2);
  verifier('deux planches, une pierre polie', (await sac()).planche === 2 && (await sac()).polie === 1, JSON.stringify(await sac()));
  await choisir('polie', 'baton', 'corde'); await page.tap('#v-sac [data-user=assembler]'); await passer(5.8);
  verifier('la hache polie, ajustée sur l’établi, dure bien plus', await A(() => window.__univers.corps.choses.objet?.tient > 300), await A(() => window.__univers.corps.choses.objet?.tient));
  // À portée de main.
  verifier('l’outil fait se range à portée de main', await page.locator('#rapides [data-place]').count() === 1); await page.tap('#rapides [data-place="0"]'); await passer(0.3);
  verifier('un toucher la range, un autre la reprend', await A(() => !window.__univers.corps.choses.tenu)); await page.tap('#rapides [data-place="0"]'); await passer(0.3); verifier('elle est en main', await A(() => window.__univers.corps.choses.objet?.nom === 'la hache')); await shot('rapides');
  await A(() => { window.__univers.corps.choses.tenu.usure = 0.6; }); await page.tap('#b-sac'); await page.tap('#v-sac [data-user=affuter]'); await passer(5);
  verifier('affûtée, elle retrouve son fil', await A(() => window.__univers.corps.choses.tenu.usure < 0.2), await A(() => window.__univers.corps.choses.tenu?.usure));
  // Le coffre.
  await A(() => { const { corps: c } = window.__univers, q = c.prise; q.x += 3; q.y = c.fond(q.x, q.z); c.sac.contenu.clear(); }); await mettre({ planche: 10, corde: 2 }); await passer(0.6);
  await choisir('planche', 'corde'); await page.tap('#v-sac [data-user=assembler]'); await passer(21); await shot('coffre');
  verifier('dix planches : un coffre', await A(() => window.__univers.corps.ateliers.la[1]?.c.fini) && await nom() === 'Ouvrir le coffre', await nom());
  await mettre({ pierre: 3 }); await choisir('pierre'); await page.tap('#v-sac [data-user=deposer]'); await page.tap('#v-sac [data-genre=coffre]');
  verifier('ce que l’on y met quitte le sac', !(await sac()).pierre && await A(() => window.__univers.corps.ateliers.la[1].coffre.nombre('pierre') === 3)); await page.tap('#v-sac [data-garde=pierre]'); await shot('coffre-ouvert'); await page.tap('#v-sac [data-user=reprendre]');
  verifier('et en revient', (await sac()).pierre === 3, JSON.stringify(await sac()));
  await page.setViewportSize({ width: 390, height: 664 }); await passer(0.2); await shot('inventaire-debout');
}

/** Chasser, dépecer, cuire, manger ; puis être chassé. */
async function chasse(nav) {
  const { page } = await surTerre(nav, { ...devices['iPhone 13 landscape'], deviceScaleFactor: 1 });
  const A = (f, x) => page.evaluate(f, x);
  await auDesert(page, 7, 22); await entrer(page);
  const passer = (s) => A((n) => { for (let i = 0; i < n * 30; i++) window.__univers.avancer(1 / 30); }, s);
  const nom = () => page.getAttribute('#b-prendre', 'aria-label');
  await A(() => { window.__univers.corps.devenir('homme4'); }); await passer(1.5);
  // Une gazelle à cinq mètres, un arc et des flèches faits de ses mains.
  await A(() => {
    const { corps: c, troupeau: t, marcheur: m } = window.__univers, R = 6.371e6;
    window.poser = (a, d, tourne = 0) => { const q = c.prise, l = m.lieu; a.marche.poser({ latitude: l.latitude + (Math.sin(q.cap) * d) / R, longitude: l.longitude + (Math.cos(q.cap) * d) / R / Math.cos(l.latitude) }); a.marche.cap = q.cap + tourne; };
    window.bete = window.__univers.gazelle; window.bete.vie.age = 3; window.bete.grandir(); window.poser(window.bete, 5); t.rejoindre(m.lieu, window.bete);
    c.sac.mettre('vert'); c.sac.mettre('corde'); c.sac.mettre('baton'); c.sac.mettre('eclat'); c.sac.mettre('fibre');
  });
  const assembler = async (...l) => { await page.tap('#b-sac'); for (const x of l) await page.tap(`#v-sac [data-sorte=${x}]`); await page.tap('#v-sac [data-user=assembler]'); await passer(5.2); };
  await assembler('baton', 'eclat', 'fibre'); await assembler('vert', 'corde');
  verifier('l’arc est en main, les flèches au carquois', await A(() => { const { choses: c } = window.__univers.corps; return c.objet?.ressort > 0 && c.traits >= 2; }));
  const tir = await A(() => {
    const { corps: c } = window.__univers, a = window.bete, q = c.prise; window.poser(a, 5);
    const viser = () => { const b = c.betes.find((x) => x.a === a); if (!b) return; a.marche.v = [0, 0, 0]; const o = c.place; c.regard.lacet = Math.atan2(o.z - b.z, b.x - o.x); c.regard.leve = Math.atan2(b.y + 0.5 - o.y, Math.hypot(b.x - o.x, b.z - o.z)); };
    let n = 0;
    for (; n < 4 && !a.plaies.length; n++) { window.poser(a, 5); for (let i = 0; i < 5; i++) window.__univers.avancer(1 / 30); viser(); c.appuyer(); for (let i = 0; i < 45; i++) { viser(); window.__univers.avancer(1 / 30); } c.relever(); for (let i = 0; i < 36; i++) window.__univers.avancer(1 / 30); }
    return { n, plaies: a.plaies.map((p) => [p.ou, +p.profond.toFixed(3)]), dans: c.choses.liste.filter((x) => x.etat === 'dans').length, peur: a.besoin };
  });
  verifier('la flèche entre dans la gazelle et y reste ; elle s’enfuit', tir.plaies.length > 0 && tir.plaies[0][1] > 0.03 && tir.dans === 1 && tir.peur === 'peur', JSON.stringify(tir));
  await passer(5);
  verifier('elle saigne : une piste reste au sol', await A(() => window.bete.sang < 1 && window.__univers.corps.traces.taches > 2), String(await A(() => [window.bete.sang, window.__univers.corps.traces.taches])));
  await page.screenshot({ path: path.join(dossier, 'univers-chasse.png') });
  await A(() => { window.bete.sang = 0.5; }); await passer(0.5);
  verifier('son sang perdu, elle meurt, et c’est compté', await A(() => window.bete.mort === 'sang') && await attendre(page, () => window.__univers.troupeau.morts.homme === 1));
  await A(() => { window.poser(window.bete, 1.2, 1.5); window.viande = window.bete.viande; }); await passer(1);
  verifier('la flèche se reprend sur le corps', await nom() === 'Prendre une flèche', await nom());
  await page.tap('#b-prendre'); await passer(2.2);
  verifier('à mains nues, il faut une lame', await nom() === 'Il faut une lame', await nom());
  await A(() => window.__univers.corps.sac.mettre('eclat')); await passer(0.3);
  verifier('avec un éclat : dépecer', await nom() === 'Dépecer', await nom());
  await page.tap('#b-prendre'); await passer(6);
  const pris = await A(() => ({ sac: Object.fromEntries(window.__univers.corps.sac.contenu), reste: window.viande - window.bete.viande }));
  verifier('la viande, la peau et un tendon passent au sac ; la viande manque au corps', pris.sac.viande === 3 && pris.sac.peau === 1 && pris.sac.corde === 1 && Math.abs(pris.reste - 1.5) < 1e-6, JSON.stringify(pris));
  await page.screenshot({ path: path.join(dossier, 'univers-depouille.png') });
  // Cuire : la viande au bord d'un feu, sans que l'herbe prenne.
  await A(() => { const { corps: c } = window.__univers, q = c.prise; window.bete.marche.poser({ latitude: 0.3, longitude: 0.3 }); c.feux.incendie.prendre = () => false; c.feux.allumer(q.x + Math.cos(q.cap) * 1.1, q.z - Math.sin(q.cap) * 1.1, [1, 1, 1, 1].map(() => ({ masse: 0.9, eau: 0.05 }))); });
  await passer(1);
  verifier('près du feu : cuire la viande', await nom() === 'Cuire la viande', await nom());
  await page.tap('#b-prendre'); await passer(3.2);
  verifier('le morceau est sur sa broche', await A(() => window.__univers.corps.broches.la.length === 1));
  for (let i = 0; i < 8 && await nom() !== 'Prendre la viande grillée'; i++) await passer(5);
  verifier('elle cuit', await nom() === 'Prendre la viande grillée', await nom());
  await page.screenshot({ path: path.join(dossier, 'univers-broche.png') });
  await page.tap('#b-prendre'); await passer(3);
  verifier('la viande grillée est au sac', await A(() => window.__univers.corps.sac.nombre('cuite') === 1));
  // Une plaie à soi : un lien arrête le sang.
  await A(() => { const { corps: c } = window.__univers; c.feux.foyers.length = 0; c.vie.plaies.push({ ou: 'flanc', profond: 0.03, coule: 0.0008 }); }); await passer(0.4);
  verifier('il saigne : serrer la plaie', await nom() === 'Serrer la plaie', await nom());
  await page.tap('#b-prendre'); await passer(5.2);
  verifier('le sang s’arrête', await A(() => window.__univers.corps.vie.coule < 1e-4), String(await A(() => window.__univers.corps.vie.coule)));
  // Un lion a faim.
  const lutte = await A(() => {
    const { clan, corps: c, marcheur: m, u, troupeau: t } = window.__univers, R = 6.371e6;
    for (let i = 0; i < 300 && Math.abs(u.heureSolaire(m.lieu) - 11) > 0.3; i++) u.avancer(600);
    for (const b of t.betes) if (b !== window.__univers.gazelle) b.marche.poser({ latitude: m.lieu.latitude + 3000 / R, longitude: m.lieu.longitude });
    clan.fonder(m.lieu); clan.betes.length = 1; const [a] = clan.betes; a.panse = 0; a.energie = 0.4 * a.espece.reserve; c.vie.plaies.length = 0;
    a.marche.poser({ latitude: m.lieu.latitude + 14 / R, longitude: m.lieu.longitude });
    let s = 0; for (; s < 40 && !c.homme.tenue; s += 1 / 30) { const b = c.betes.find((x) => x.a === a); if (b) c.prise.cap = c.regard.lacet = Math.atan2(c.prise.z - b.z, b.x - c.prise.x) + Math.PI; window.__univers.avancer(1 / 30); }
    window.lion = a; return { s: +s.toFixed(1), tenu: !!c.homme.tenue, plaies: c.vie?.plaies.length };
  });
  verifier('un lion affamé attaque celui qui lui tourne le dos', lutte.tenu && lutte.plaies > 0, JSON.stringify(lutte));
  await passer(0.5); await page.screenshot({ path: path.join(dossier, 'univers-attaque.png') });
  const lache = await A(() => { const { corps: c } = window.__univers; let n = 0; for (; n < 12 && c.homme.tenue; n++) { c.choses.objet?.ressort && c.choses.ranger?.(); c.prise.agir('frapper'); for (let i = 0; i < 40; i++) window.__univers.avancer(1 / 30); } return { n, libre: !c.homme.tenue, vivant: !c.vie?.mort, blesse: window.lion.plaies.length }; });
  verifier('il se débat, le lion lâche', lache.libre && lache.vivant && lache.blesse > 0, JSON.stringify(lache));
}

/** Le lion : l'appeler, le voir chasser, tenir, manger ; une plaie se voit ; et revenir à la gazelle. */
async function lion(nav) {
  const { page, A } = await surTerre(nav, { viewport: { width: 640, height: 400 } });
  await A(() => {
    const { u, vue, marcheur, gazelle, troupeau } = window.__univers;
    const l = { latitude: 7 * Math.PI / 180, longitude: 22 * Math.PI / 180 };
    vue.foyer = 'terre'; vue.D = 14; vue.lieu = l;
    gazelle.naitre(l); troupeau.rejoindre(l, gazelle);
    marcheur.poser({ latitude: l.latitude, longitude: l.longitude - 9e-5 });
    for (let i = 0; i < 300 && Math.abs(u.heureSolaire(l) - 10) > 0.3; i++) u.avancer(600);
  });
  await page.waitForFunction(() => { const t = window.__univers.dessin.terrain; return t.mesure.manque === 0 && t.partis.size === 0; }, null, { timeout: 60000 });
  await page.keyboard.press('p');
  verifier('avant qu’on l’appelle, aucun lion', await A(() => window.__univers.clan.betes.length === 0));
  await page.keyboard.press('l');
  verifier('L : un clan arrive, on suit une lionne, dessinée', await attendre(page, () => { const { clan, gazelle: g, dessin, etat } = window.__univers; return clan.vivants.length === 4 && clan.betes.includes(g) && etat().incarne === 'gazelle' && dessin.gazelle.forme === 'lionne' && dessin.gazelle.objet.visible; }));
  verifier('laissée seule, elle part en chasse', await attendre(page, () => window.__univers.gazelle.besoin === 'chasse'));
  await page.waitForFunction(() => !window.__univers.vue.route, null, { timeout: 20000 });
  // Une prise, telle que ses pattes la font.
  await A(() => {
    const { gazelle: g, troupeau: t, vue } = window.__univers;
    const b = t.vivantes.find((a) => a.vie.age > 2);
    const l = g.marche.lieu;
    b.marche.poser({ latitude: l.latitude, longitude: l.longitude + 1.3e-7 });
    [g.tient, b.tenue, window.proie] = [b, g, b];
    b.blesser('croupe', 100, 0.04, { chair: 2500, fatal: 0.4, caille: 60 });
    vue.D = 5; vue.lieu = l;
  });
  verifier('elle la tient : la même force, en sens contraire, sur les deux corps', await attendre(page, () => { const { gazelle: g } = window.__univers; const [a, b] = [g.marche.parts.prise, window.proie.marche.parts.prise]; return a && b && Math.hypot(...b) > 0.3 && a[0] * b[0] + a[1] * b[1] < 0; }));
  verifier('la flèche de la prise se voit', await attendre(page, () => document.body.textContent.includes('prise')));
  verifier('sa plaie se voit : une facette s’assombrit', await A(() => [...window.__univers.dessin.corpsDe].some(([a, x]) => a === window.proie && x.corps.signe !== '')));
  await page.screenshot({ path: path.join(dossier, 'univers-lion.png') });
  await page.keyboard.press('Enter');
  verifier('l’œil des lois dit ce qu’elle fait, en mots justes', await attendre(page, () => { const t = document.getElementById('lois').textContent; return /Lionne, sa proie à la gorge/.test(t) && /de son oxygène/.test(t) && !/NaN|undefined/.test(t); }));
  await page.keyboard.press('Escape');
  const avant = await A(() => { window.proie.mourir('etouffee'); return window.__univers.gazelle.panse; });
  verifier('la proie morte, elle mange', await attendre(page, (p) => window.__univers.gazelle.occupation === 'mange' && window.__univers.gazelle.panse > p + 0.05, avant));
  // Des mois, puis elle vit toujours par ses prises.
  const x = await A(() => { const { u, troupeau: t, clan: c } = window.__univers; for (let k = 0; k < 400; k++) { u.age += 1 / 365.25; t.avancer(u); } const m = c.morts; return { v: c.vivants.length + c.errants.length, du: 4 + c.naissances - m.faim - m.soif - m.age - m.blessure - c.partis + c.venus - c.alles }; });
  verifier('un an passe : le compte des lions est juste', x.v === x.du, JSON.stringify(x));
  await page.keyboard.press('g');
  verifier('G : on redevient une gazelle', await attendre(page, () => { const { troupeau: t, gazelle: g, dessin } = window.__univers; return t.betes.includes(g) && dessin.gazelle.forme === 'gazelle'; }));
  await page.waitForFunction(() => !window.__univers.vue.route, null, { timeout: 20000 });
  await A(() => { window.__univers.vue.D = 300; });
  await page.mouse.click(120, 330, { button: 'right' });
  await attendre(page, () => !!document.querySelector('[data-qui=lion]'));
  await A(() => document.querySelector('[data-qui=lion]').click());
  verifier('par le sol, on fait venir les lions ici', await attendre(page, () => { const { clan, gazelle: g } = window.__univers; return clan.betes.includes(g) && !g.mort; }));
}

/** Les voisins : quatre prés autour, des jeunes qui passent de l'un à l'autre, et on peut aller y suivre une autre gazelle. */
async function voisins(nav) {
  const { page, A } = await surTerre(nav, { viewport: { width: 640, height: 400 } });
  await A(() => {
    const { u, vue, marcheur, gazelle, troupeau } = window.__univers;
    const l = { latitude: 7 * Math.PI / 180, longitude: 22 * Math.PI / 180 };
    vue.foyer = 'terre'; vue.D = 14; vue.lieu = l;
    gazelle.naitre(l); troupeau.rejoindre(l, gazelle);
    marcheur.poser({ latitude: l.latitude, longitude: l.longitude - 9e-5 });
    for (let i = 0; i < 300 && Math.abs(u.heureSolaire(l) - 10) > 0.3; i++) u.avancer(600);
  });
  await page.keyboard.press('p');
  verifier('quatre troupeaux voisins, chacun sur son pré', await attendre(page, () => window.__univers.voisinage.autres.length === 4 && window.__univers.u.paturage.autres.length === 4));
  const x = await A(() => {
    const { u, voisinage: v, gazelle: g, clan } = window.__univers;
    for (let k = 0; k < 1500; k++) { u.age += 1 / 365.25; v.avancer(u, new Set(), 0, g); }
    const du = v.troupeaux.map((t) => 12 + t.naissances + t.arrives - t.partis - t.morts.faim - t.morts.soif - t.morts.age - t.morts.lion - t.morts.homme);
    return { passages: v.passages, juste: v.troupeaux.every((t, k) => t.vivantes.length === du[k]), lions: clan.betes.length + v.clans.length, n: v.troupeaux.map((t) => t.vivantes.length) };
  });
  verifier('quatre ans : des jeunes sont passés d’un pré à l’autre, chaque compte est juste, aucun lion', x.passages > 3 && x.juste && x.lions === 0, JSON.stringify(x));
  verifier('le narrateur le dit', await attendre(page, () => /s’en va|Une autre arrive|petit est né|légères|lourdes|nombreuses/.test(document.body.textContent)));
  // On va voir un pré voisin.
  await A(() => { const { voisinage: v, vue } = window.__univers; const t = v.autres.find((y) => y.vivantes.length > 3); window.la = t.vivantes[0]; window.autreTroupeau = t.vivantes; vue.D = 60; vue.lieu = window.la.marche.lieu; });
  await page.waitForFunction(() => { const t = window.__univers.dessin.terrain; return t.mesure.manque === 0 && t.partis.size === 0; }, null, { timeout: 60000 });
  verifier('là-bas, les gazelles ont un corps', await attendre(page, () => window.__univers.dessin.gazellesVues.filter((y) => window.autreTroupeau.includes(y.bete)).length >= 2));
  await page.screenshot({ path: path.join(dossier, 'univers-voisins.png') });
  const ou = await A(() => { const y = window.__univers.dessin.gazellesVues.filter((z) => window.autreTroupeau.includes(z.bete) && z.x > 60 && z.x < 580 && z.y > 60 && z.y < 340)[0]; return y ? { x: y.x, y: y.y } : null; });
  verifier('l’une d’elles est à portée de main', !!ou);
  if (ou) await page.mouse.click(ou.x, ou.y);
  verifier('un clic : on la suit, son troupeau devient le nôtre', await attendre(page, () => { const { gazelle: g, troupeau: t, etat } = window.__univers; return window.autreTroupeau.includes(g) && t.betes.includes(g) && etat().incarne === 'gazelle'; }));
  await page.keyboard.press('g');
  await page.waitForFunction(() => !window.__univers.vue.route && window.__univers.vue.D < 6, null, { timeout: 20000 });
  await A(() => { window.__univers.vue.D = 9; });
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(dossier, 'univers-voisine.png') });
  await page.keyboard.press('Enter');
  verifier('l’œil des lois dit les départs et les arrivées', await attendre(page, () => { const t = document.getElementById('lois').textContent; return /parties chez les voisins/.test(t) && !/NaN|undefined/.test(t); }), await A(() => { const { gazelle: g, troupeau: t, oeil } = window.__univers; return JSON.stringify({ sujet: oeil.sujet, mort: g.mort, suivie: t.betes.includes(g), arrives: t.arrives, partis: t.partis, texte: document.getElementById('lois').textContent.slice(0, 300) }); }));
}

/** Le criquet, l'abeille, le poisson : les appeler, les voir vivre, les mener, et faire disparaître leur nectar. */
async function petits(nav) {
  const { page, A } = await surTerre(nav, { viewport: { width: 640, height: 400 } });
  await A(() => {
    const { u, vue, marcheur, gazelle, troupeau } = window.__univers;
    const l = { latitude: 7 * Math.PI / 180, longitude: 22 * Math.PI / 180 };
    vue.foyer = 'terre'; vue.D = 14; vue.lieu = l;
    gazelle.naitre(l); troupeau.rejoindre(l, gazelle);
    marcheur.poser({ latitude: l.latitude, longitude: l.longitude - 9e-5 });
    for (let i = 0; i < 300 && Math.abs(u.heureSolaire(l) - 9) > 0.2; i++) u.avancer(300);
  });
  await page.waitForFunction(() => { const t = window.__univers.dessin.terrain; return t.mesure.manque === 0 && t.partis.size === 0; }, null, { timeout: 60000 });
  await page.keyboard.press('p');
  const lue = async (nom) => { await page.keyboard.press('Enter'); const ok = await attendre(page, (n) => { const t = document.getElementById('lois').textContent; return t.includes(n) && !/NaN|undefined|Infinity/.test(t); }, nom); await page.keyboard.press('Escape'); return ok; };

  await page.keyboard.press('c');
  verifier('C : les criquets, on en suit un de près', await attendre(page, () => { const { petit: a, vue, dessin } = window.__univers; return a?.espece.sorte === 'criquet' && !vue.route && vue.D < 0.5 && dessin.petitVu?.r > 10; }));
  verifier('laissé seul, il va à l’herbe et la mange', await attendre(page, () => window.__univers.petit.occupation === 'mange'));
  verifier('l’œil des lois lit le criquet', await lue('Criquet'));
  await page.keyboard.down('ArrowUp'); await page.keyboard.press(' ');
  verifier('Espace : il saute', await attendre(page, () => !window.__univers.petit.marche.auSol));
  await page.keyboard.up('ArrowUp');

  await page.keyboard.press('b');
  verifier('B : l’abeille, ses ailes la portent', await attendre(page, () => { const { petit: a, dessin } = window.__univers; return a?.espece.sorte === 'abeille' && dessin.petitVu && a.marche.parts.ailes?.[2] > 8; }));
  verifier('elle se pose sur une fleur, au centimètre près', await attendre(page, () => { const a = window.__univers.petit; return a.occupation === 'mange' && a.but?.quoi === 'fleur' && Math.hypot(a.but.e, a.but.n) < 0.025; }));
  await page.screenshot({ path: path.join(dossier, 'univers-abeille.png') });
  verifier('l’œil des lois lit l’abeille', await lue('Abeille'));
  await A(() => { const { u } = window.__univers; window.nectar = u.registre.valeur('nectar'); u.registre.changer('nectar', 0); });
  verifier('sans nectar, plus une fleur', await attendre(page, () => window.__univers.peuples.abeille.fleurs.length === 0));
  await A(() => window.__univers.u.registre.changer('nectar', window.nectar));

  await page.keyboard.press('o');
  verifier('O : le poisson, dans l’eau, avec son banc', await attendre(page, () => { const { petit: a, vue, dessin, peuples } = window.__univers; return a?.espece.sorte === 'poisson' && !vue.route && dessin.petitVu && a.marche.trempe > 0.07 && peuples.poisson.corps.length > 5; }));
  verifier('l’eau porte exactement son poids', await A(() => { const { archimede: x, P } = window.__univers.petit.marche.parts; return Math.abs(x[2] + P[2]) < 0.05 * Math.abs(P[2]); }));
  await page.screenshot({ path: path.join(dossier, 'univers-poisson.png') });
  verifier('l’œil des lois lit le poisson', await lue('Poisson'));
  await page.keyboard.press('g');
  verifier('G : on redevient une gazelle', await attendre(page, () => window.__univers.etat().incarne === 'gazelle'));
}

/** Sous le sol : à la pioche. Une fosse, son tas, puis une tranchée, une galerie, la pénombre, et l'œil qui ne traverse rien. */
async function auSol(nav) {
  const { page } = await surTerre(nav, { ...devices['iPhone 13 landscape'], deviceScaleFactor: 1 });
  const A = (f, x) => page.evaluate(f, x); await auDesert(page, 7, 22); await entrer(page);
  const passer = (s) => A((n) => { for (let i = 0; i < n * 30; i++) window.__univers.avancer(1 / 30); }, s);
  const shot = async (n) => { await page.waitForTimeout(200); await page.screenshot({ path: path.join(dossier, `univers-${n}.png`) }); };
  await A(() => {
    const c = window.__univers.corps;
    /** Creuse devant lui, sans attendre : une tranchée en pente, puis une galerie. */
    window.trancher = (long, galerie) => { const p = c.prise, l = c.regard.lacet, u = [Math.cos(l), -Math.sin(l)], k = c.chantiers.fouille(p.x, p.z, c.marche.lieu), y0 = p.y; p.cap = l;
      for (let d = 0.6; d < long; d += 0.2) for (let h = y0 - 0.45 * d + 0.5; h < y0 + 1; h += 0.35) for (const e of [-0.4, 0, 0.4]) k.f.enlever(p.x + u[0] * d - u[1] * e - k.X, h, p.z + u[1] * d + u[0] * e - k.Z, 0.5);
      const y = y0 - 0.45 * long; for (let d = long; d < long + galerie; d += 0.25) for (const h of [0.5, 1]) k.f.enlever(p.x + u[0] * d - k.X, y + h, p.z + u[1] * d - k.Z, 0.5); return k; };
    window.oeilLibre = () => { const q = c.place; return !c.chantiers.solide(q.x, q.y, q.z); };
  });
  return { page, A, passer, shot };
}
/** Le four : garnir, allumer, souffler, sortir ; puis la forge, et un outil de métal. */
async function four(nav) {
  const { page, A, passer, shot } = await auSol(nav), nom = () => page.getAttribute('#b-prendre', 'aria-label');
  const mettre = (o) => A((q) => { const { sac } = window.__univers.corps; for (const [s, n] of Object.entries(q)) sac.mettre(s, n, 0.9); }, o), sac = () => A(() => Object.fromEntries(window.__univers.corps.sac.contenu)), vider = () => A(() => window.__univers.corps.sac.contenu.clear());
  const F = (q = 'four') => A((k) => { const o = window.__univers.corps.ateliers.la.find((x) => x.c.quoi === k), f = o?.four; return f && { T: Math.round(f.T), allume: f.allume, feu: { ...f.feu }, charge: f.charge.map((p) => [p.s, p.etat, +p.fait.toFixed(2)]), souffle: +f.souffle.toFixed(2) }; }, q);
  const devant = (q, x, z) => A(([k, a, b]) => { const c = window.__univers.corps, o = c.ateliers.la.find((w) => w.c.quoi === k), [X, , Z] = c.ateliers.point(o, a, 0, b), p = c.prise; p.x = X; p.z = Z; p.action = null; p.cap = Math.atan2(p.z - o.z, o.x - p.x); c.regard.lacet = p.cap - 0.7; c.regard.leve = -0.22; }, [q, x, z]);
  const fermer = async () => { if (await page.isVisible('#v-sac')) await page.tap('#b-sac'); };
  // Bâtir de ses mains.
  await A(() => { window.__univers.corps.devenir('homme4'); }); await passer(1.5); await mettre({ pierre: 8, argile: 4 }); await page.tap('#b-sac'); for (const x of ['pierre', 'argile']) await page.tap(`#v-sac [data-sorte=${x}]`);
  verifier('des pierres et de l’argile : un four', await page.getAttribute('#v-sac [data-user=assembler]', 'aria-label') === 'Un four'); await shot('four-plan'); await page.tap('#v-sac [data-user=assembler]'); await passer(9); await shot('four-chantier'); await passer(14);
  verifier('le four est bâti, et vide', (await F())?.charge.length === 0, JSON.stringify(await F()));
  // Modeler, puis cuire.
  await mettre({ argile: 1, bois: 14, fibre: 1 }); await page.tap('#b-sac'); await page.tap('#v-sac [data-sorte=argile]'); await shot('argile');
  verifier('l’argile se modèle de deux façons', JSON.stringify(await A(() => [...document.querySelectorAll('#v-sac [data-user^=assembler]')].map((b) => b.getAttribute('aria-label')))) === JSON.stringify(['Une brique crue', 'Un pot cru']));
  await page.tap('#v-sac [data-user="assembler:1"]'); await passer(2.4); await shot('petrir'); await passer(4); verifier('un pot cru', (await sac()).potcru === 1, JSON.stringify(await sac()));
  await passer(0.3); verifier('sa main propose le four', await nom() === 'Voir le four', await nom()); await page.tap('#b-prendre'); await page.tap('#v-sac [data-idee="cuire:potcru"]'); await page.tap('#v-sac [data-idee="feu:bois"]');
  verifier('garni : un pot, et du bois', (await F()).charge[0][0] === 'potcru' && (await F()).feu.bois > 2, JSON.stringify(await F())); await shot('four-garni'); await page.tap('#v-sac [data-user=allumer]');
  await passer(2); for (let i = 0; i < 60 && !(await F()).allume; i++) await passer(0.5); verifier('allumé en frottant deux bois', (await F()).allume, JSON.stringify(await F()));
  await passer(4); await shot('four-allume'); for (let i = 0; i < 60 && (await F()).charge[0][1] === 'chauffe'; i++) { await passer(1); if ((await F()).feu.bois < 1) { await A(() => window.__univers.corps.ateliers.la[0].four.nourrir('bois', 3)); } }
  verifier('cuit sans éclater', (await F()).charge[0][1] === 'pret', JSON.stringify(await F())); await fermer(); await passer(0.3); verifier('sa main propose de le sortir', await nom() === 'Sortir ce qui est prêt', await nom()); await page.tap('#b-prendre'); await passer(3); verifier('un pot de terre cuite', (await sac()).pot === 1, JSON.stringify(await sac()));
  await page.context().close();
}
/** Le cuivre : du charbon, et de l'air. */
async function cuivre(nav) {
  const { page, A, passer, shot } = await auSol(nav), nom = () => page.getAttribute('#b-prendre', 'aria-label');
  const mettre = (o) => A((q) => { const { sac } = window.__univers.corps; for (const [s, n] of Object.entries(q)) sac.mettre(s, n, 0.9); }, o), sac = () => A(() => Object.fromEntries(window.__univers.corps.sac.contenu)), vider = () => A(() => window.__univers.corps.sac.contenu.clear());
  const F = (q = 'four') => A((k) => { const o = window.__univers.corps.ateliers.la.find((x) => x.c.quoi === k), f = o?.four; return f && { T: Math.round(f.T), allume: f.allume, feu: { ...f.feu }, charge: f.charge.map((p) => [p.s, p.etat, +p.fait.toFixed(2)]), souffle: +f.souffle.toFixed(2) }; }, q);
  const devant = (q, x, z) => A(([k, a, b]) => { const c = window.__univers.corps, o = c.ateliers.la.find((w) => w.c.quoi === k), [X, , Z] = c.ateliers.point(o, a, 0, b), p = c.prise; p.x = X; p.z = Z; p.action = null; p.cap = Math.atan2(p.z - o.z, o.x - p.x); c.regard.lacet = p.cap - 0.7; c.regard.leve = -0.22; }, [q, x, z]);
  const fermer = async () => { if (await page.isVisible('#v-sac')) await page.tap('#b-sac'); };
  await A(() => { const c = window.__univers.corps; c.naitreAteliers(); c.regard.lacet += 2; c.prise.cap += 2; c.naitreAteliers(); c.devenir('homme4'); }); await passer(1.5); await A(() => { const f = window.__univers.corps.ateliers.la[1].four; f.nourrir('bois', 1); f.allume = true; f.T = 700; });
  await vider(); await mettre({ malachite: 2, soufflet: 1, charbon: 18 }); await devant('four', 0, 1.2); await passer(0.3); await fermer(); await page.tap('#b-sac'); await page.tap('#v-sac [data-genre=four]'); await page.tap('#v-sac [data-idee="cuire:malachite"]'); for (let i = 0; i < 3; i++) await page.tap('#v-sac [data-idee="feu:charbon"]');
  const seul = async () => { await fermer(); for (let i = 0; i < 8; i++) await passer(1); return (await F()).T; }, T0 = await seul(); await passer(0.3); verifier('sans souffler, le cuivre ne coule pas', T0 < 1085 && (await F()).charge.every((p) => p[1] === 'chauffe'), T0);
  verifier('sa main propose le soufflet', await nom() === 'Actionner le soufflet', await nom()); await page.tap('#b-prendre'); await passer(5); await shot('soufflet'); for (let i = 0; i < 70 && (await F()).charge.some((p) => p[1] === 'chauffe'); i++) { await passer(1); if (!(await A(() => window.__univers.corps.prise.action))) { await passer(0.2); if (/soufflet/.test(await nom())) await page.tap('#b-prendre'); } }
  verifier('le soufflet pousse la chaleur au-delà de 1 085 degrés', (await F()).T > 1085 && (await F()).charge.every((p) => p[1] === 'pret'), JSON.stringify(await F())); await passer(0.5); await page.tap('#b-prendre'); await passer(3); verifier('deux lingots de cuivre', (await sac()).cuivre === 2, JSON.stringify(await sac()));
  await page.context().close();
}
async function forge(nav) {
  const { page, A, passer, shot } = await auSol(nav), nom = () => page.getAttribute('#b-prendre', 'aria-label');
  await page.tap('#b-pouvoirs'); await page.tap('#b-forge'); await passer(0.5); await A(() => { window.__univers.corps.regard.lacet += 1.5; window.__univers.corps.prise.cap += 1.5; }); await page.tap('#b-pouvoirs'); await page.tap('#b-forge'); await passer(0.5); await A(() => { window.__univers.corps.regard.lacet += 1.5; window.__univers.corps.prise.cap += 1.5; }); await page.tap('#b-pouvoirs'); await page.tap('#b-forge'); await passer(0.5); await A(() => { window.__univers.corps.regard.lacet += 1.6; window.__univers.corps.prise.cap += 1.6; }); await page.tap('#b-pouvoirs'); await page.tap('#b-forge'); await passer(0.5); await shot('ateliers');
  verifier('le Marcheur fait naître quatre ateliers', JSON.stringify(await A(() => window.__univers.corps.ateliers.la.map((o) => [o.c.quoi, o.c.fini, !!o.four, o.coffre?.nombre('charbon') ?? 0]))) === JSON.stringify([['etabli', true, false, 0], ['four', true, true, 0], ['forge', true, true, 0], ['coffre', true, false, 40]]), await A(() => window.__univers.corps.ateliers.la.map((o) => o.c.quoi)));
  await A(() => { const c = window.__univers.corps; c.devenir('homme4'); }); await passer(1.5);
  const place = (x, z, l = 0.8) => A(([a, b, w]) => { const c = window.__univers.corps, o = c.ateliers.la.find((q) => q.c.quoi === 'forge'), [X, , Z] = c.ateliers.point(o, a, 0, b), p = c.prise; p.x = X; p.z = Z; p.cap = Math.atan2(p.z - o.z, o.x - p.x); c.regard.lacet = p.cap - w; c.regard.leve = -0.2; }, [x, z, l]);
  await A(() => { const { corps: c } = window.__univers, f = c.ateliers.la.find((q) => q.c.quoi === 'forge').four; c.sac.mettre('loupe', 2); c.sac.mettre('baton', 1); f.nourrir('charbon', 5.5); f.allume = true; }); await place(0, 0.62); await passer(0.5);
  await page.tap('#b-sac'); await page.tap('#v-sac [data-sorte=loupe]'); verifier('froide, la forge ne sert à rien', /trop froide/.test(await page.textContent('#v-sac .fiche')), await page.textContent('#v-sac .fiche')); await page.tap('#b-sac');
  verifier('elle a son soufflet', await nom() === 'Actionner le soufflet', await nom()); await page.tap('#b-prendre'); await passer(4); await shot('forge-soufflet'); const T = () => A(() => window.__univers.corps.ateliers.la.find((q) => q.c.quoi === 'forge').four.T); for (let i = 0; i < 30 && await T() < 1150; i++) await passer(1);
  verifier('le métal peut y rougir', await T() > 1100, await T()); await A(() => { window.__univers.corps.prise.action = null; }); await place(0.6, 0.7); await passer(0.2);
  const choisir = async (...l) => { await page.tap('#b-sac'); for (const x of l) await page.tap(`#v-sac [data-sorte=${x}]`); }, chaud = () => A(() => { const { four: f } = window.__univers.corps.ateliers.la.find((q) => q.c.quoi === 'forge'); f.T = 1180; f.feu.charbon = 5; });
  for (let i = 0; i < 2; i++) { await chaud(); await choisir('loupe'); await page.tap('#v-sac [data-user=assembler]'); await passer(3.4); if (!i) { await shot('forger'); await passer(0.3); await shot('forger-2'); await passer(0.3); await shot('forger-3'); } await passer(7); }
  verifier('deux loupes battues : deux lingots de fer', await A(() => window.__univers.corps.sac.nombre('fer')) === 2, await A(() => Object.fromEntries(window.__univers.corps.sac.contenu))); await chaud(); await choisir('fer', 'baton'); await shot('forge-choix');
  verifier('le fer et un bâton : la main choisit la forme', JSON.stringify(await A(() => [...document.querySelectorAll('#v-sac [data-user^=assembler]')].map((b) => b.getAttribute('aria-label')))) === JSON.stringify(['Une lance de fer', 'Une hache de fer', 'Une pioche de fer']));
  await page.tap('#v-sac [data-user="assembler:2"]'); await passer(11); verifier('une pioche de fer en main', await A(() => window.__univers.corps.choses.objet?.nom) === 'la pioche de fer', await A(() => window.__univers.corps.choses.objet?.nom)); await A(() => { window.__univers.corps.regard.lacet += 2.2; }); await passer(0.4); await shot('pioche-fer');
  verifier('le bouton de frappe creuse', await page.getAttribute('#b-frapper', 'aria-label') === 'Creuser');
  // La nuit, elle se voit de loin.
  await page.context().close();
}
/** Les filons : on les reconnaît à ce qui affleure, on les suit en creusant. */
async function filon(nav) {
  const { page, A, passer, shot } = await auSol(nav);
  const f = await A(() => { const c = window.__univers.corps; return c.autourDeLui.filons(c.marche.lieu).slice(0, 3); }); verifier('un filon n’est pas loin', f.length > 0, JSON.stringify(f.map((x) => [x.m, Math.round(x.e), Math.round(x.n)])));
  if (!f.length) return page.context().close();
  await page.tap('#b-pouvoirs'); await page.tap('#b-pioche'); await passer(0.4); verifier('la pioche dit où il est', /m vers/.test(await page.textContent('body')));
  await A(({ e, n }) => { const c = window.__univers.corps, p = c.prise; p.x += e; p.z -= n; }, f[0]); await passer(1.5); await page.waitForTimeout(1500); await passer(1);
  verifier('des morceaux affleurent au-dessus', await A((m) => window.__univers.corps.recoltes.la.filter((t) => t.sorte === m).length, f[0].m) > 1); await A(() => { const c = window.__univers.corps, t = c.recoltes.la.find((x) => /^filon/.test(x.cle)), p = c.prise; p.x = t.x - 1.1; p.z = t.z; c.regard.lacet = 0; c.regard.leve = -0.45; }); await passer(0.5); await shot('affleure');
  const trouve = await A((m) => { const c = window.__univers.corps, p = c.prise, a = c.autourDeLui.filons(c.marche.lieu)[0], X0 = p.x + a.e, Z0 = p.z - a.n, vus = new Set(); let prof = 99; for (let v = -2; v <= 2; v += 0.25) { const x = X0 - Math.sin(a.cap) * v, z = Z0 - Math.cos(a.cap) * v, k = c.chantiers.fouille(x, z, c.la(x, z)), y = c.fond(x, z); for (let d = 0.1; d < 14; d += 0.1) { const s = k.f.solide(x - k.X, y - d, z - k.Z); if (s) vus.add(s); if (s === m) prof = Math.min(prof, d); } } return { vus: [...vus], prof, m }; }, f[0].m);
  verifier('dessous, le filon traverse la roche', trouve.prof < 12, JSON.stringify(trouve));
  await page.context().close();
}
/** Un atelier déjà bâti, devant soi. */
const pose = (A, quoi) => A((k) => { const { corps: c } = window.__univers, { ateliers: a, prise: p } = c, o = a.ouvrir(k, p.x + 0.95 * Math.cos(p.cap), p.z - 0.95 * Math.sin(p.cap), p.cap + Math.PI / 2); for (const [s, n] of o.c.plan.besoin) o.c.mis.set(s, n); a.achever(o); }, quoi);
/** Le laboratoire : on le bâtit, on mélange, on chauffe, et l'eau de mer rend son sel et son eau douce. */
async function labo(nav) {
  const { page, A, passer, shot } = await auSol(nav), nom = () => page.getAttribute('#b-prendre', 'aria-label'), fiche = () => page.textContent('#v-sac .fiche'), verser = async (s, n = 1) => { for (let i = 0; i < n; i++) await page.tap(`#v-sac [data-verser=${s}]`); }, faire = (q) => page.tap(`#v-sac [data-user=labo-${q}]`);
  const mettre = (o) => A((q) => { const { sac } = window.__univers.corps; for (const [s, n] of Object.entries(q)) sac.mettre(s, n, 0.9); }, o), nombre = (s) => A((q) => window.__univers.corps.sac.nombre(q), s), F = () => A(() => { const f = window.__univers.corps.ateliers.la.find((x) => x.c.quoi === 'laboratoire')?.fiole; return f && { eau: Math.round(f.eau), T: Math.round(f.T), recu: Math.round(f.recu), pH: +f.pH.toFixed(1), h2: +f.part('H2').toFixed(2), chauffe: f.chauffe }; });
  await A(() => window.__univers.corps.devenir('homme4')); await passer(1.5); await mettre({ planche: 4, verre: 3, baton: 4, corde: 2, pot: 1 }); await page.tap('#b-sac'); for (const x of ['planche', 'verre']) await page.tap(`#v-sac [data-sorte=${x}]`);
  verifier('des planches et du verre : un laboratoire', await page.getAttribute('#v-sac [data-user=assembler]', 'aria-label') === 'Un laboratoire'); await shot('labo-plan'); await page.tap('#v-sac [data-user=assembler]'); await passer(9); await shot('labo-chantier'); await passer(18);
  verifier('il est bâti, sa fiole est vide', (await F())?.eau === 0, JSON.stringify(await F())); await passer(0.4); await shot('labo-monde');
  verifier('sa main propose une expérience', await nom() === 'Faire une expérience', await nom()); await mettre({ fruit: 4, malachite: 1, fer: 1, cuivre: 1, charbon: 8, pot: 1 }); await page.tap('#b-prendre'); await passer(0.2);
  // Un acide, une pierre verte : du cuivre dissous ; du fer : le cuivre revient.
  await verser('fruit', 4); await passer(0.3); verifier('le jus d’un fruit est acide', (await F()).pH < 2.6, JSON.stringify(await F())); await verser('malachite', 2); for (let i = 0; i < 12 && !/bleuit/.test(await fiche()); i++) await passer(1); await passer(3);
  verifier('la malachite s’y défait, l’eau bleuit', /bleuit/.test(await fiche()) && /Cu²⁺/.test(await fiche()), await fiche()); await shot('labo-bleu');
  await verser('fer', 2); for (let i = 0; i < 20 && !/couvre de cuivre/.test(await fiche()); i++) await passer(0.5); verifier('le fer se couvre de cuivre', /couvre de cuivre/.test(await fiche()), await fiche());
  for (let i = 0; i < 60 && (await F()).h2 < 0.06; i++) await passer(1); await faire('flamme'); await passer(0.1); verifier('le gaz qui en sort claque : de l’hydrogène', /claquement/.test(await fiche()), await fiche() + JSON.stringify(await F())); await shot('labo-claque');
  await faire('courant'); await passer(0.1); verifier('deux métaux dans cette eau : un courant', /Fer et cuivre : 0,\d\d volt/.test(await fiche()), await fiche()); await faire('cahier'); await passer(0.1); verifier('le cahier garde ce que l’on a vu', /Le cahier : [4-9] sur/.test(await fiche()), await fiche()); await shot('labo-cahier'); await faire('cahier'); await faire('vider');
}
/** L'eau de mer rend son eau douce, puis son sel. */
async function distiller(nav) {
  const { page, A, passer, shot } = await auSol(nav), nom = () => page.getAttribute('#b-prendre', 'aria-label'), fiche = () => page.textContent('#v-sac .fiche'), verser = async (s, n = 1) => { for (let i = 0; i < n; i++) await page.tap(`#v-sac [data-verser=${s}]`); }, faire = (q) => page.tap(`#v-sac [data-user=labo-${q}]`);
  const mettre = (o) => A((q) => { const { sac } = window.__univers.corps; for (const [s, n] of Object.entries(q)) sac.mettre(s, n, 0.9); }, o), nombre = (s) => A((q) => window.__univers.corps.sac.nombre(q), s), F = () => A(() => { const f = window.__univers.corps.ateliers.la.find((x) => x.c.quoi === 'laboratoire')?.fiole; return f && { eau: Math.round(f.eau), T: Math.round(f.T), recu: Math.round(f.recu), pH: +f.pH.toFixed(1), h2: +f.part('H2').toFixed(2), chauffe: f.chauffe }; });
  await A(() => window.__univers.corps.devenir('homme4')); await passer(1.5); await pose(A, 'laboratoire'); await passer(0.4); await mettre({ mer: 1, charbon: 8 }); await page.tap('#b-prendre'); await passer(0.2); await verser('mer', 4); verifier('le pot vide revient au sac', await nombre('pot') === 1); await faire('feu'); await passer(4); await shot('labo-chauffe');
  for (let i = 0; i < 30 && !/bout/.test(await fiche()); i++) await passer(0.5); const bout = await F(), ici = await A(() => window.__univers.u.altitude(window.__univers.corps.marche.lieu)); verifier('elle bout, un peu au-dessus de l’eau pure', /L’eau bout/.test(await fiche()) && bout.T >= 98 - ici / 300 && bout.T < 103, JSON.stringify([bout, ici]));
  for (let i = 0; i < 40 && (await F()).recu < 400; i++) await passer(1); await shot('labo-bout');
  for (let i = 0; i < 60 && (await F()).eau > 3; i++) { await passer(1); if (!(await F()).chauffe) await faire('feu'); } if ((await F()).chauffe) await faire('feu'); await passer(0.2); await shot('labo-sel'); await faire('recueillir'); verifier('il reste du sel, une poignée par litre', await nombre('sel') === 1, JSON.stringify([await nombre('sel'), await F()]));
  await page.tap('#b-sac'); await passer(0.5); await shot('labo-fin');
}
/** Un lit : on le bâtit, on s'y couche le soir, on s'y réveille au matin ; et dormir rend le Marcheur. */
async function lit(nav) {
  const { page } = await surTerre(nav, { ...devices['iPhone 13 landscape'], deviceScaleFactor: 1 });
  const A = (f, x) => page.evaluate(f, x);
  await auDesert(page, 7, 22); await entrer(page);
  const passer = (s) => A((n) => { for (let i = 0; i < n * 30; i++) window.__univers.avancer(1 / 30); }, s), nom = () => page.getAttribute('#b-prendre', 'aria-label'), shot = (n) => page.screenshot({ path: path.join(dossier, `univers-${n}.png`) });
  await A(() => window.__univers.corps.devenir('homme2')); await passer(1.5);
  await A(() => { const { sac: s } = window.__univers.corps; s.contenu.clear(); s.mettre('baton', 6); s.mettre('corde', 3); s.mettre('fibre', 7); });
  await page.tap('#b-sac'); for (const x of ['baton', 'corde', 'fibre']) await page.tap(`#v-sac [data-sorte=${x}]`);
  verifier('des bâtons, une corde et des fibres : un lit', /lit/i.test(await page.getAttribute('#v-sac [data-user=assembler]', 'aria-label') ?? ''), await page.getAttribute('#v-sac [data-user=assembler]', 'aria-label'));
  await page.tap('#v-sac [data-user=assembler]'); await passer(9); await shot('lit-bati'); await passer(24);
  verifier('bâti pièce par pièce, il propose de dormir', await nom() === 'Dormir', `${await nom()} ${await A(() => JSON.stringify([...window.__univers.corps.ateliers.la.at(-1).c.mis]))}`); await shot('lit-fini');
  verifier('plus de bouton pour s’asseoir ou s’allonger', await A(() => !document.querySelector('#b-coucher, [data-posture]')));
  // La nuit vient : on se couche au crépuscule.
  await A(() => { const { u, vue, corps: c } = window.__univers; for (let i = 0; i < 400 && Math.abs(u.heureSolaire(vue.lieu) - 20.5) > 0.2; i++) u.avancer(600); c.vie.veille = 14; });
  await passer(0.5); await page.tap('#b-prendre'); await passer(1.6); await shot('lit-va');
  const etat = () => A(() => { const { corps: c, u, vue } = window.__univers, o = c.ateliers.la.at(-1), { e, f } = c.etre(c.nomCorps), P = (n) => { const v = f.groupe.position.clone().set(...e.ou(n)).applyQuaternion(f.groupe.quaternion).add(f.groupe.position), [a, b] = c.ateliers.dedans(o, v.x, v.z); return [a, v.y - o.y, b].map((x) => +x.toFixed(2)); }; return { posture: c.prise.posture, lit: c.lit && !c.lit.va, dort: c.endormi, tete: P('head'), bassin: P('pelvis'), pied: P('foot_l'), heure: +u.heureSolaire(vue.lieu).toFixed(1), veille: +(c.vie?.veille ?? 0).toFixed(1), T: +(c.vie?.T ?? 0).toFixed(1) }; });
  for (let i = 0; i < 8 && !(await etat()).lit; i++) await passer(0.5);
  await passer(1.2); await shot('lit-assis'); await passer(5); const c = await etat(); await shot('lit-couche');
  verifier('allongé sur le matelas, la tête sur l’oreiller', c.tete[0] > 0.6 && c.tete[0] < 1 && Math.abs(c.tete[2]) < 0.25 && c.bassin[1] > 0.22 && c.bassin[1] < 0.5 && c.pied[0] > -1.1, JSON.stringify(c));
  await passer(5); const n = await etat(); await shot('lit-nuit'); verifier('il dort, et la nuit file', n.dort && n.heure !== c.heure, JSON.stringify(n));
  let m; for (let i = 0; i < 60; i++) { await passer(0.5); m = await etat(); if (!m.dort) break; } await shot('lit-matin');
  verifier('il se réveille au matin, reposé', m.heure > 5.5 && m.heure < 9 && m.veille < 0.5 && m.T > 35.5, JSON.stringify(m));
  await passer(5); const d = await A(() => { const { corps: q } = window.__univers, o = q.ateliers.la.at(-1); return { posture: q.prise.posture, lit: !!q.lit, loin: q.ateliers.dedans(o, q.prise.x, q.prise.z)[1] * q.ateliers.cote(o, q.prise.x, q.prise.z), haut: q.prise.y - q.fond(q.prise.x, q.prise.z) }; }); await shot('lit-debout');
  verifier('debout au bord du lit', d.posture === 'debout' && !d.lit && d.loin > 0.5 && Math.abs(d.haut) < 0.05, JSON.stringify(d));
  // Bouger, c'est changer d'avis ; dormir rend le Marcheur.
  await passer(0.5); await A(() => window.__univers.corps.prendreOuPoser()); await passer(0.3); await page.keyboard.down('w'); await passer(0.4); await page.keyboard.up('w'); verifier('toucher au manche annule', await A(() => !window.__univers.corps.lit));
  await A(() => { const { corps: q } = window.__univers, [x, , z] = q.ateliers.point(q.ateliers.la.at(-1), -1.5, 0, 0); q.prise.x = x; q.prise.z = z; }); await passer(0.6); await A(() => window.__univers.corps.prendreOuPoser()); await passer(13);
  verifier('endormi, il peut redevenir le Marcheur', await page.isVisible('#b-redevenir')); await page.tap('#b-redevenir'); await passer(6);
  verifier('et il se relève du lit', await A(() => { const { corps: q } = window.__univers; return q.etat === 'marcheur' && !q.lit && q.prise.posture === 'debout' && q.gestes.leve > 0.95; }));
}
/** L'armurerie : on dessine, la forme décide de tout ; puis on forge, et l'on frappe. */
async function armurerie(nav) {
  const { page, A, passer, shot } = await auSol(nav), dit = () => page.textContent('#v-arme .fiche'), nom = () => page.getAttribute('#b-prendre', 'aria-label'), arme = () => A(() => { const { armurier: t } = window.__univers.corps; return { d: t.d, b: t.bilan }; });
  const ecran = (i) => A((k) => { const { armurier: t } = window.__univers.corps, r = document.querySelector('#v-arme canvas').getBoundingClientRect(), n = t.d.forme.length, a = t.d.forme[Math.floor(k) % n], b = t.d.forme[Math.ceil(k) % n], q = k % 1, p = t.ecran([a[0] + (b[0] - a[0]) * q, a[1] + (b[1] - a[1]) * q]); return [p[0] + r.left, p[1] + r.top]; }, i), T = (q) => page.tap(`#v-arme ${q}`);
  await page.tap('#b-pouvoirs'); await page.tap('#b-arme'); await passer(0.8); await shot('arme-epee'); const o = await arme(); verifier('une épée d’acier trempé : un kilo, et elle tient', o.d.nom === 'l’épée' && o.b.masse > 0.8 && o.b.masse < 1.5 && o.b.tient, JSON.stringify(o.b));
  const tient = await A(() => { const r = (s) => document.querySelector(`#v-arme ${s}`).getBoundingClientRect(), [f, v, q] = ['.fiche', '.vues', '.outils'].map(r); return { dans: f.right <= innerWidth && f.bottom <= innerHeight && v.right <= f.left + 1 && q.right <= v.left + 1, doigt: [...document.querySelectorAll('#v-arme :is(.outils, .vues, .faire) button')].filter((b) => b.offsetWidth).every((b) => b.getBoundingClientRect().height >= 40), large: document.documentElement.scrollWidth <= innerWidth }; }); verifier('téléphone : la table tient dans l’écran', tient.dans && tient.doigt && tient.large, JSON.stringify(tient));
  // Un point tiré, un côté touché, un fil.
  await T('[data-volet=modeles]'); await passer(0.2); await shot('arme-exemples'); await T('[data-modele="2"]'); await passer(1); await shot('arme-hache'); const h = await arme(), k = h.d.fil.indexOf(true), [X, Y] = await ecran(k); await page.mouse.move(X, Y); await page.mouse.down(); await page.mouse.move(X, Y + 12, { steps: 4 }); await page.mouse.move(X, Y + 24, { steps: 4 }); await page.mouse.up(); await passer(0.2);
  const h2 = await arme(); verifier('tirer un point alourdit le fer', h2.b.fer > h.b.fer * 1.02 && h2.d.forme.length === h.d.forme.length, JSON.stringify([h.b.fer, h2.b.fer])); await T('[data-annuler]'); verifier('annuler le rend', Math.abs((await arme()).b.fer - h.b.fer) < 1e-9);
  await T('[data-outil=fil]'); for (const q of [0.5, 1.5]) await page.touchscreen.tap(...await ecran(k + q)); await passer(0.1); verifier('sans son fil, la hache n’est plus qu’une masse', (await arme()).d.nom === 'la masse' && (await arme()).b.entre === 0, JSON.stringify(await arme())); for (const q of [0.5, 1.5]) await page.touchscreen.tap(...await ecran(k + q)); await passer(0.1); verifier('aiguisée de nouveau, elle tranche', (await arme()).d.nom === 'la hache');
  await T('[data-outil=points]'); const n0 = h.d.forme.length; await page.touchscreen.tap(...await ecran(n0 - 1 + 0.5)); await passer(0.1); verifier('toucher un côté y ajoute un point', (await arme()).d.forme.length === n0 + 1);
  await T('[data-volet=reglages]'); await passer(0.2); await shot('arme-mesures'); for (let i = 0; i < 8; i++) await T('[data-regle=r][data-pas="-1"]'); verifier('un manche trop mince casserait : elle le dit', /manche casserait/.test(await dit()), await dit()); await T('[data-essayer]'); for (const q of [0.8, 0.5, 0.5]) { await passer(q); await shot(`arme-essai-${q === 0.8 ? 1 : (await A(() => window.__univers.corps.armurier.essai?.t > 1.4)) ? 3 : 2}`); } await passer(3);
}
/** Une lame trop mince, un arc trop court ; puis l'épée naît dans la main du Marcheur. */
async function epee(nav) {
  const { page, A, passer, shot } = await auSol(nav), dit = () => page.textContent('#v-arme .fiche'), T = (q) => page.tap(`#v-arme ${q}`); await page.tap('#b-pouvoirs'); await page.tap('#b-arme'); await passer(0.8);
  await T('[data-volet=modeles]'); await T('[data-modele="0"]'); await T('[data-volet=reglages]'); await T('[data-metal=fer]'); for (let i = 0; i < 6; i++) await T('[data-regle=e][data-pas="-1"]'); verifier('trop mince, le fer se tordrait', /se tordrait/.test(await dit()), await dit()); await T('[data-essayer]'); await passer(1.7); await shot('arme-tordue'); await passer(3);
  await T('[data-volet=modeles]'); await T('[data-modele="5"]'); await passer(1); await shot('arme-arc'); await T('[data-volet=reglages]'); for (let i = 0; i < 8; i++) await T('[data-regle=long][data-pas="-1"]'); for (let i = 0; i < 10 && !/casserait/.test(await dit()); i++) await T('[data-regle=large][data-pas="-1"]'); verifier('un arc court et étroit casserait', /casserait/.test(await dit()), await dit()); await T('[data-essayer]'); await passer(1.9); await shot('arme-arc-casse'); await passer(3);
  await T('[data-volet=modeles]'); await T('[data-modele="0"]'); await passer(0.6); await T('[data-vue=volume]'); await passer(0.8); await shot('arme-volume'); await T('[data-forger]'); await passer(1); verifier('le Marcheur la fait naître dans sa main', await A(() => window.__univers.corps.choses.objet?.nom) === 'l’épée d’acier'); await A(() => { window.__univers.corps.regard.lacet += 2.3; }); await passer(0.6); await shot('arme-main'); await A(() => { window.__univers.corps.regard.lacet -= 0.9; }); await page.tap('#b-frapper'); for (const i of [1, 2, 3]) { await passer(0.2); await shot(`arme-coup-${i}`); } await passer(2);
}
/** De ses mains : l'armurerie, puis la forge. */
async function forger(nav) {
  const { page, A, passer, shot } = await auSol(nav), nom = () => page.getAttribute('#b-prendre', 'aria-label'), T = (q) => page.tap(`#v-arme ${q}`); await A(() => window.__univers.corps.devenir('homme4')); await passer(1.5); const mettre = (q) => A((l) => { const { sac } = window.__univers.corps; for (const [s, n] of Object.entries(l)) sac.mettre(s, n, 0.9); }, q);
  await A(() => { const { sac: s } = window.__univers.corps; s.contenu.clear(); s.mettre('planche', 6); s.mettre('polie', 1, 0.9); s.mettre('buche', 1); s.mettre('baton', 4); s.mettre('corde', 2); }); await page.tap('#b-sac'); for (const x of ['planche', 'polie']) await page.tap(`#v-sac [data-sorte=${x}]`); verifier('des planches et une pierre polie : une armurerie', await page.getAttribute('#v-sac [data-user=assembler]', 'aria-label') === 'Une armurerie'); await page.tap('#v-sac [data-user=assembler]'); await passer(26);
  await mettre({ buche: 1 }); await passer(0.4); if (/Continuer/.test(await nom() ?? '')) { await page.tap('#b-prendre'); await passer(20); } await passer(0.5); verifier('bâtie, elle propose de dessiner', await nom() === 'Dessiner une arme', await nom()); await shot('armurerie-monde'); await page.tap('#b-prendre'); await passer(0.6); await T('[data-volet=modeles]'); await T('[data-modele="4"]'); await mettre({ fer: 4, baton: 1 }); await T('[data-forger]'); await passer(0.4); verifier('sans forge, le dessin attend', await A(() => !!window.__univers.corps.aForger));
  await A(() => { const { corps: c } = window.__univers, { ateliers: a, prise: p } = c, [x, z] = [p.x - 3 * Math.cos(p.cap), p.z + 3 * Math.sin(p.cap)], o = a.ouvrir('forge', x, z, p.cap - Math.PI / 2); for (const [s, n] of o.c.plan.besoin) o.c.mis.set(s, n); a.achever(o); o.four.nourrir('charbon', 5); o.four.allume = true; o.four.T = 1150; const [X, , Z] = a.point(o, 0.6, 0, 0.7); p.x = X; p.z = Z; p.cap = Math.atan2(p.z - o.z, o.x - p.x); c.regard.lacet = p.cap - 0.8; }); await passer(0.5);
  verifier('à la forge chaude, sa main propose de la battre', await nom() === 'Forger la masse', await nom()); await page.tap('#b-prendre'); await passer(4); await shot('arme-forge'); await passer(8); verifier('elle est faite, le fer est compté', await A(() => { const { corps: c } = window.__univers; return c.choses.objet?.nom === 'la masse de fer' && c.sac.nombre('fer') === 0; }), JSON.stringify(await A(() => [window.__univers.corps.choses.objet?.nom, Object.fromEntries(window.__univers.corps.sac.contenu)])));
  await page.tap('#b-sac'); await passer(0.3); await shot('arme-fiche'); verifier('sa fiche dit ce qu’elle vaut', /tout s’écrase/.test(await page.textContent('#v-sac .fiche'))); await page.tap('#b-sac'); await A(() => { window.__univers.corps.regard.lacet += 2.4; }); await page.tap('#b-frapper'); await passer(0.5); await shot('arme-masse');
}
/** Choisir son arme sans rouvrir les pouvoirs, couper le son, et ce que l'on dit d'un mur soufflé. */
async function choisir(nav) {
  const { page, A, passer, shot } = await auSol(nav), l = () => A(() => [...document.querySelectorAll('#rapides button')].map((b) => [b.getAttribute('aria-label'), b.getAttribute('aria-pressed'), b.getBoundingClientRect().height])), tient = () => A(() => window.__univers.corps.choses.objet?.nom);
  await page.tap('#b-pouvoirs'); await page.tap('#b-fusil'); await passer(0.7); const q = await l(); verifier('l’arme en main, les quatre sont à portée de doigt', q.length === 4 && q[0][1] === 'true' && q.every((x) => x[2] >= 44), JSON.stringify(q)); await shot('choix-pistolet');
  await page.tap('#rapides button:nth-child(4)'); await passer(0.4); const t = await tient(); await page.tap('#rapides button:nth-child(2)'); await passer(0.4); verifier('un appui change d’arme', /tromblon/.test(t) && /fusil/.test(await tient()) && (await l())[1][1] === 'true', `${t}, ${await tient()}`); await shot('choix-fusil');
  await A(() => { const c = window.__univers.corps; c.appuyer(true); for (let i = 0; i < 30; i++) window.__univers.avancer(1 / 30); }); await shot('choix-joue'); await A(() => { window.__univers.corps.regard.leve = -0.05; window.__univers.corps.relever(); window.__univers.corps.bruits.reveiller(); }); await passer(2.5);
  await page.tap('#b-menu'); await shot('choix-son'); await page.tap('#b-son'); verifier('le son se coupe', await A(() => window.__univers.corps.bruits.muet) && await page.getAttribute('#b-son', 'aria-label') === 'Remettre le son'); await page.tap('#b-son'); await page.tap('#b-menu');
  await A(() => window.__univers.corps.architecturer()); await passer(0.3); await page.tap('#v-maison [data-volet=modeles]'); await page.tap('#v-maison [data-modele="0"]'); await passer(0.6); await page.tap('#v-maison [data-poser]'); await passer(0.8); await page.tap('#b-prendre'); await passer(2.6);
  await A(() => { const c = window.__univers.corps, [e] = c.edifices.la, q = c.prise, [x, z] = c.edifices.monde(e, 5, 9); q.x = x; q.z = z; q.y = c.fond(x, z); c.regard.lacet = Math.atan2(-(e.z - z), e.x - x); const [X, Z] = c.edifices.monde(e, 1.5, 4.4); window.dits = []; const d = c.autourDeLui.dire; c.autourDeLui.dire = (...m) => { window.dits.push(m.join(' ')); d(...m); }; c.eclater(X, c.fond(X, Z) + 0.1, Z, 4e6); }); await passer(0.7); await shot('choix-fumee'); await passer(1.5);
  const dits = await A(() => window.dits); verifier('un mur soufflé se dit soufflé', dits.some((x) => /souffle/.test(x)) && !dits.some((x) => /linteau/.test(x)), JSON.stringify(dits));
  await A(() => window.__univers.corps.naitreArme()); await passer(0.3); await A(() => window.__univers.corps.devenir('homme4')); await passer(1.5); verifier('l’humain retrouve ses propres places', (await l()).every((x) => !/acier/.test(x[0])), JSON.stringify(await l()));
}
/** Les armes à feu du Marcheur : elles naissent dans sa main, se visent au doigt, se rechargent, et font peur. */
async function tirer(nav) {
  const { page, A, passer, shot } = await auSol(nav), nom = () => page.getAttribute('#b-frapper', 'aria-label'), E = () => A(() => { const c = window.__univers.corps; return { o: c.choses.objet?.nom, coups: c.choses.tenu?.coups, vole: c.tirs.la.length, joue: c.prise.joue, vise: c.prise.vise?.quoi, leve: c.regard.leve }; });
  const naitre = async (b) => { await page.tap('#b-pouvoirs'); await page.tap(b); await passer(0.7); };
  await page.tap('#b-pouvoirs'); await passer(0.2); await shot('pouvoirs'); const roue = await A(() => { const l = [...document.querySelectorAll('#v-pouvoirs .rond:not([hidden])')].map((b) => b.getBoundingClientRect()).filter((r) => r.width); let d = 1e9; l.forEach((a, i) => l.slice(i + 1).forEach((b) => { d = Math.min(d, Math.hypot(a.x + a.width / 2 - b.x - b.width / 2, a.y + a.height / 2 - b.y - b.height / 2) - (a.width + b.width) / 2); })); return { d, dans: l.every((r) => r.top >= 0 && r.bottom <= innerHeight) }; }); verifier('la roue des pouvoirs : rien ne se touche, tout tient', roue.d > 0 && roue.dans, JSON.stringify(roue)); await page.tap('#b-pouvoirs');
  await naitre('#b-fusil'); verifier('une arme naît dans sa main', (await E()).o === 'le pistolet d’acier' && await nom() === 'Tirer', JSON.stringify(await E())); await shot('tir-pistolet-porte');
  const b = await page.locator('#b-frapper').boundingBox(), cdp = await page.context().newCDPSession(page), doigt = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }] });
  await A(() => { window.__univers.corps.regard.lacet += 0.9; }); await doigt('touchStart'); await passer(0.7); const v = await E(); verifier('l’appui tenu vise sans tirer', v.vise === 'feu' && v.coups === 8 && await page.isVisible('#viseur'), JSON.stringify(v)); await shot('tir-pistolet'); await doigt('touchEnd'); await passer(1 / 30); const t = await E(); await shot('tir-pistolet-feu'); verifier('lâché, un coup part, et le recul lève le regard', t.coups === 7 && t.leve > v.leve, JSON.stringify(t)); await passer(3); verifier('puis il baisse son arme', (await E()).joue === 0 && (await E()).vole === 0);
  await page.tap('#b-recharger'); await passer(3); verifier('le bouton recharge', (await E()).coups === 8 && await page.isHidden('#b-recharger'));
  await naitre('#b-fusil'); await doigt('touchStart'); await passer(0.7); await shot('tir-fusil'); await A(() => { window.__univers.corps.regard.lacet += 1.6; }); await passer(0.5); await shot('tir-fusil-cote'); await doigt('touchEnd'); await passer(1 / 30); await shot('tir-fusil-feu'); await passer(0.2); await shot('tir-fusil-fumee'); await passer(2);
  await naitre('#b-fusil'); await doigt('touchStart'); await passer(1.2); const r = await E(); await shot('tir-rafale'); await doigt('touchEnd'); await passer(0.1); verifier('la mitraillette enchaîne', r.coups < 24 && r.coups > 10, JSON.stringify(r)); await passer(2);
  await naitre('#b-fusil'); await doigt('touchStart'); await passer(0.7); await shot('tir-tromblon'); await doigt('touchEnd'); await passer(1 / 30); verifier('le tromblon lâche une gerbe', await A(() => window.__univers.corps.choses.tenu.coups) === 1); await shot('tir-tromblon-feu'); await passer(2);
  // Une gazelle : la balle entre, le corps décide ; les autres fuient le bruit.
  await naitre('#b-fusil'); await naitre('#b-fusil');
  await A(() => { const { corps: c, troupeau: t, marcheur: m, gazelle: g } = window.__univers, q = c.prise, R = 6.371e6, l = m.lieu, w = q.cap; g.vie.age = 3; g.grandir(); g.marche.poser({ latitude: l.latitude + (Math.sin(w) * 9) / R, longitude: l.longitude + (Math.cos(w) * 9) / R / Math.cos(l.latitude) }); g.marche.cap = w + 1.6; window.cible = g; t.rejoindre(m.lieu, g); }); await passer(0.1);
  const m = await A(() => { const c = window.__univers.corps, p = c.prise, q = c.betes.find((x) => x.a === window.cible); if (!q) return null; const o = [p.x, p.y + 1.4, p.z], d = [q.x - o[0], q.y + 0.65 * q.haut - o[1], q.z - o[2]], L = Math.hypot(...d); c.tirs.partir({ nom: 'une balle', masse: 0.01, longueur: 1, pointe: 1, tranchant: 0, large: 0.009, ressort: 0, air: 0.0012 }, o, d.map((x) => (x / L) * 748)); c.detonner(2800); const peur = window.cible.frayeur; window.__univers.avancer(1 / 30); window.__univers.avancer(1 / 30); return { d: L, plaies: q.a.plaies.length, mort: q.a.mort, peur, vole: c.tirs.la.length }; });
  verifier('une balle blesse la bête touchée', !!m && (m.plaies > 0 || !!m.mort), JSON.stringify(m)); verifier('le bruit effraie', !!m && m.peur > 0.3, String(m?.peur)); await passer(1); await shot('tir-gazelle');
}
/** Une charge : le cratère, au kilo près, le souffle, et ce qu'il fait à ceux qui sont trop près. */
async function exploser(nav) {
  const { page, A, passer, shot } = await auSol(nav);
  await page.tap('#b-pouvoirs'); await page.tap('#b-bombe'); await passer(0.7); verifier('une charge naît dans sa main, et se lance', await page.getAttribute('#b-frapper', 'aria-label') === 'Lancer' && await A(() => !!window.__univers.corps.choses.objet?.charge)); await A(() => { window.__univers.corps.regard.lacet += 0.8; }); await passer(0.4); await shot('charge-main');
  // Elle est lancée pour de vrai, puis la mèche finit.
  const b = await page.locator('#b-frapper').boundingBox(), cdp = await page.context().newCDPSession(page), doigt = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }] });
  await A(() => { window.__univers.corps.regard.leve = -0.22; }); await doigt('touchStart'); await passer(0.8); await doigt('touchEnd'); await passer(1); const vol = await A(() => window.__univers.corps.choses.liste.some((c) => c.meche > 0)); verifier('lancée, sa mèche brûle', vol);
  await A(() => { const c = window.__univers.corps, q = c.eclater.bind(c); c.eclater = (...x) => { window.boum = x; q(...x); }; }); let n = 0; while (!(await A(() => !!window.boum)) && n++ < 120) await passer(1 / 30); verifier('elle éclate', await A(() => !!window.boum)); const tour = await A(() => Math.max(...window.__univers.corps.chantiers.la.flatMap((k) => [...k.f.colonnes.values()].filter((o) => o.touchee).map((o) => o.l.at(-1).h - o.H)))); verifier('la terre retombe en couronne, pas en tours', tour < 0.9, String(tour)); await shot('explosion-1'); for (const [i, s] of [[2, 0.07], [3, 0.12], [4, 0.3], [5, 0.8], [6, 2]]) { await passer(s); await shot(`explosion-${i}`); }
  const f = await A(() => { const c = window.__univers.corps, r = c.chantiers.la.map((k) => { const l = [...k.f.colonnes.values()].filter((o) => o.touchee); return { bas: Math.min(...l.map((o) => o.l.at(-1).h - o.H)), haut: Math.max(...l.map((o) => o.l.at(-1).h - o.H)) }; }); return { r, etat: c.etat, debris: c.fracas.nombre }; }); verifier('elle laisse un cratère et une couronne de terre', f.r.some((k) => k.bas < -0.3) && f.r.some((k) => k.haut > 0.05), JSON.stringify(f)); await passer(4); verifier('la fumée se disperse', await A(() => window.__univers.corps.fracas.nombre) === 0);
  await A(() => { const c = window.__univers.corps, [x, , z] = window.boum; c.prise.x = x - 3.4; c.prise.z = z; c.prise.y = c.fond(x - 3.4, z); c.regard.lacet = 0; c.regard.leve = -0.5; }); await passer(1.5); await shot('cratere');
  // Un mur de terre à deux mètres, une charge posée contre lui, une autre à côté : elle part aussi.
  const mur = await A(() => { const c = window.__univers.corps, p = c.prise; p.x -= 25; p.y = c.fond(p.x, p.z); return 1; }); await passer(1);
  const chaine = await A(() => { const c = window.__univers.corps, p = c.prise, av = (s) => { for (let i = 0; i < s * 30; i++) window.__univers.avancer(1 / 30); }; let n = 0; const q = c.eclater; c.eclater = (...x) => { n++; q(...x); }; const o = { nom: 'une charge d’orage', masse: 0.7, longueur: 0.16, pointe: 0, tranchant: 0, ressort: 0, air: 0.01, charge: { energie: 4e6, meche: 2.6 } }; for (const d of [9, 10.5]) { c.choses.fabriquer(o, p); av(0.1); const k = c.choses.tenu; c.choses.lacher(p); k.p.set(p.x + d, c.fond(p.x + d, p.z) + 0.1, p.z); k.meche = undefined; } av(1); const avant = n; const l = c.choses.charges(p.x + 9, p.y, p.z, 1.2); if (l[0]) l[0].meche = 0; av(1); return { avant, n }; }); verifier('une charge en allume une autre', chaine.avant === 0 && chaine.n === 2, JSON.stringify(chaine));
  // Un humain : loin, rien ; près, blessé ; dessus, mort. Un mur l'abrite.
  await A(() => window.__univers.corps.devenir('homme4')); await passer(1.5); const h = await A(() => { const c = window.__univers.corps, p = c.prise, r = {}; for (const d of [30, 6, 1]) { c.vie.plaies = []; c.eclater(p.x + d, p.y + 0.1, p.z, 4e6); r[d] = { plaies: c.vie.plaies.length, mort: c.vie.mort, vx: +p.vx.toFixed(1) }; p.vx = p.vz = 0; } return r; }); verifier('un humain : loin rien, près blessé, dessus mort', h[30].plaies === 0 && !h[30].mort && h[6].plaies > 0 && !h[6].mort && h[1].mort === 'souffle', JSON.stringify(h));
}
/** De ses mains : balles, charge, et un fusil battu à la forge ; un canon de bronze finit par éclater. */
async function canon(nav) {
  const { page, A, passer, shot } = await auSol(nav), nom = () => page.getAttribute('#v-sac [data-user=assembler]', 'aria-label'), S = (s) => A((q) => window.__univers.corps.sac.nombre(q), s); await A(() => window.__univers.corps.devenir('homme4')); await passer(1.5);
  await A(() => { const { sac: s } = window.__univers.corps; s.contenu.clear(); for (const [q, n] of [['orage', 5], ['fer', 5], ['corde', 1], ['planche', 1]]) s.mettre(q, n); }); await page.tap('#b-sac'); await shot('orage-sac'); for (const x of ['orage', 'fer']) await page.tap(`#v-sac [data-sorte=${x}]`); verifier('de l’orage et du métal : des balles', await nom() === 'Des balles', await nom()); await page.tap('#v-sac [data-user=assembler]'); await passer(6); verifier('vingt-quatre balles', await S('balle') === 24, String(await S('balle')));
  if (await page.isHidden('#v-sac')) await page.tap('#b-sac'); for (const x of ['orage', 'corde']) await page.tap(`#v-sac [data-sorte=${x}]`); verifier('trois pierres dans une corde : une charge', await nom() === 'Une charge d’orage', await nom());
  await A(() => { const { corps: c } = window.__univers, { ateliers: a, prise: p } = c, [x, z] = [p.x - 3 * Math.cos(p.cap), p.z + 3 * Math.sin(p.cap)], o = a.ouvrir('forge', x, z, p.cap - Math.PI / 2); for (const [s, n] of o.c.plan.besoin) o.c.mis.set(s, n); a.achever(o); o.four.nourrir('charbon', 5); o.four.allume = true; o.four.T = 1150; const [X, , Z] = a.point(o, 0.6, 0, 0.7); p.x = X; p.z = Z; p.cap = Math.atan2(p.z - o.z, o.x - p.x); c.regard.lacet = p.cap - 0.8; }); await passer(0.5);
  if (await page.isVisible('#v-sac')) await page.tap('#b-sac'); await page.tap('#b-sac'); for (const x of ['orage', 'fer', 'planche']) await page.tap(`#v-sac [data-sorte=${x}]`); await shot('forge-fusil'); const formes = await A(() => document.querySelector('#v-sac').textContent); await A(() => { const l = [...document.querySelectorAll('#v-sac button')].find((b) => /fusil/i.test(b.getAttribute('aria-label') ?? '')); l?.click(); }); if (await page.isVisible('#v-sac [data-user=assembler]')) await page.tap('#v-sac [data-user=assembler]'); await passer(12); const o = await A(() => ({ o: window.__univers.corps.choses.objet?.nom, coups: window.__univers.corps.choses.tenu?.coups, fer: window.__univers.corps.sac.nombre('fer') })); verifier('la forge en fait un fusil de fer', o.o === 'le fusil de fer' && o.fer === 0, JSON.stringify([o, formes.slice(0, 200)]));
  await A(() => { const c = window.__univers.corps; c.regard.lacet += 2.6; c.choses.tenu.coups = 0; }); await passer(0.4); await page.tap('#b-recharger'); await passer(3); verifier('recharger prend cinq balles dans le sac', await S('balle') === 19 && await A(() => window.__univers.corps.choses.tenu.coups) === 5, String(await S('balle'))); if (await page.isHidden('#v-sac')) await page.tap('#b-sac'); await passer(0.2); await shot('fusil-fiche'); await page.tap('#b-sac');
  const bronze = await A(() => { const c = window.__univers.corps, t = c.choses.tenu; t.o = { ...t.o, nom: 'le fusil de bronze', tir: { ...t.o.tir, limite: 1400 } }; let n = 0; for (; n < 60 && c.choses.tenu; n++) { t.coups = 5; c.tirer(t); for (let i = 0; i < 6; i++) window.__univers.avancer(1 / 30); } return { n, plaies: c.vie.plaies.length, mort: c.vie.mort }; }); verifier('un canon trop mou finit par éclater dans les mains', bronze.n > 4 && bronze.n < 40 && bronze.plaies > 0 && !bronze.mort, JSON.stringify(bronze));
}
async function creuser(nav) {
  const { page, A, passer, shot } = await auSol(nav);
  await A(() => { window.__univers.corps.devenir('homme4'); }); await passer(1.5);
  await A(() => { const { sac: s } = window.__univers.corps; s.mettre('pierre', 1, 0.9); s.mettre('baton', 1); s.mettre('corde', 1); });
  await page.tap('#b-sac'); for (const x of ['pierre', 'baton', 'corde']) await page.tap(`#v-sac [data-sorte=${x}]`);
  verifier('une pierre, un bâton, une corde : une pioche', await page.getAttribute('#v-sac [data-user=assembler]', 'aria-label') === 'Une pioche');
  await page.tap('#v-sac [data-user=assembler]'); await passer(6); if (await page.isVisible('#v-sac')) await page.tap('#b-sac');
  verifier('le bouton de frappe devient celui de la pioche', await page.getAttribute('#b-frapper', 'aria-label') === 'Creuser');
  const b = await page.locator('#b-frapper').boundingBox(), cdp = await page.context().newCDPSession(page), doigt = (type) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: b.x + b.width / 2, y: b.y + b.height / 2 }] });
  await A(() => { window.__univers.corps.regard.leve = -0.7; }); await doigt('touchStart');
  await passer(0.45); await shot('pioche-haut'); await passer(0.45); await shot('pioche-bas');
  await passer(8); await doigt('touchEnd'); await passer(1.2);
  const f = await A(() => { const c = window.__univers.corps, k = c.chantiers.la[0], H = [...(k?.f.colonnes.values() ?? [])].filter((o) => o.touchee).map((o) => o.l.at(-1).h - o.H); return { bas: Math.min(...H), haut: Math.max(...H), action: c.prise.action?.nom, usure: c.choses.tenu.usure }; });
  verifier('l’appui tenu enchaîne les coups : la fosse se creuse', f.bas < -0.3, JSON.stringify(f)); verifier('la terre sortie fait un tas', f.haut > 0.08); verifier('l’appui lâché, il s’arrête', !f.action); verifier('la terre use peu la pioche', f.usure > 0 && f.usure < 0.1, f.usure.toFixed(3));
  await shot('fosse');
  // Reprendre de la terre au tas, puis la reverser.
  const t = await A(() => { const c = window.__univers.corps, p = c.prise, k = c.chantiers.la[0], o = [...k.f.colonnes.values()].filter((q) => q.touchee).sort((a, z) => z.l.at(-1).h - z.H - a.l.at(-1).h + a.H)[0]; p.x = o.x + k.X - 0.55; p.z = o.z + k.Z; p.cap = 0; c.regard.lacet = 0; p.y = c.fond(p.x, p.z); return c.offre?.nom; });
  verifier('devant le tas, on peut en prendre une brassée', /terre|sable|argile/.test(t ?? ''), t);
  await A(() => window.__univers.corps.offre.faire()); await passer(2.5);
  verifier('elle est dans le sac', await A(() => ['terre', 'sable', 'argile'].some((s) => (window.__univers.corps.sac.contenu.get?.(s) ?? Object.fromEntries(window.__univers.corps.sac.contenu)[s] ?? 0) > 0)));
  // La roche : un coup la raye à peine, et use.
  const r = await A(() => { const c = window.__univers.corps, p = c.prise, k = c.chantiers.la[0], X = p.x + 1, Z = p.z; for (let h = 0; h > -5; h -= 0.3) k.f.enlever(X - k.X, p.y + h, Z - k.Z, 0.6); const u = c.choses.tenu.usure, q = c.ouvrir(X, p.y - 5.4, Z, 60 * 30 * 0.8, 0.5); return { m: q?.[0].m, V: q?.reduce((s, x) => s + x.V, 0) }; });
  verifier('la roche résiste : trente fois moins qu’en terre', r.V < 0.001, JSON.stringify(r));
}
async function galerie(nav) {
  const { page, A, passer, shot } = await auSol(nav);
  await A(() => { window.__univers.corps.devenir('femme2'); }); await passer(1.5);
  await A(() => { window.trancher(5, 3.5); }); await passer(0.4); await shot('tranchee');
  await page.keyboard.down('ArrowUp'); await passer(9.5); await page.keyboard.up('ArrowUp');
  const e = () => A(() => { const c = window.__univers.corps, p = c.prise; return { bas: p.y - c.chantiers.la[0].f.col(0, 0).H, posture: p.posture, clarte: c.papier.clarte.value, plafond: c.place3.plafond(p.x, p.z) - p.y, libre: window.oeilLibre() }; });
  const g = await e(); verifier('elle descend la tranchée et entre dans la galerie', g.bas < -1.8 && g.plafond < 2, JSON.stringify(g));
  verifier('sous la voûte basse, elle se baisse d’elle-même', g.posture === 'accroupi'); verifier('le jour baisse avec elle', g.clarte < 0.5); verifier('l’œil derrière elle n’est pas dans la terre', g.libre); await shot('galerie');
  await A(() => { window.__univers.corps.regard.lacet += Math.PI; }); await passer(1.2); verifier('retournée, l’œil reste dans la galerie', (await e()).libre); await shot('galerie-dos');
  await A(() => window.__univers.corps.changerVue()); await passer(1); verifier('à la première personne aussi', (await e()).libre); await shot('galerie-oeil'); await A(() => window.__univers.corps.changerVue());
  await page.keyboard.down('ArrowUp'); await passer(14); await page.keyboard.up('ArrowUp'); const s = await e(); verifier('elle ressort, et se relève', s.posture === 'debout' && s.bas > -0.4, JSON.stringify(s));
  // Une salle trop large sous la terre : elle prévient, puis tombe.
  const v = await A(() => { const c = window.__univers.corps, p = c.prise, k = c.chantiers.la[0], dits = [], { dire } = c.autourDeLui; c.autourDeLui.dire = (a, b) => { dits.push(a); dire(a, b); }; p.x += 9; p.y = c.fond(p.x, p.z);
    for (let a = -1.4; a <= 1.4; a += 0.35) for (let b = -1.4; b <= 1.4; b += 0.35) for (const h of [-1.5, -1.1]) k.f.enlever(p.x + 3 + a - k.X, p.y + h, p.z + b - k.Z, 0.4);
    const o = () => { let s = 0; for (let a = -1.2; a <= 1.2; a += 0.3) s = Math.min(s, k.f.sol(p.x + 3 + a - k.X, p.z - k.Z) - k.f.en(p.x + 3 + a - k.X, p.z - k.Z).H); return s; }, h0 = o(); for (let i = 0; i < 30 * 25; i++) window.__univers.avancer(1 / 30); c.autourDeLui.dire = dire; return { dits, chute: o() - h0 }; });
  verifier('une salle trop large pour la terre s’effondre, et le narrateur le dit', v.chute < -0.3 && v.dits.some((d) => /voûte|plafond/.test(d)), JSON.stringify(v)); await shot('effondree');
  const d = await A(() => { const c = window.__univers.corps, avant = c.vie.jambe; c.recu = { kg: 160, haut: 2, t: 0.01 }; window.__univers.avancer(1 / 30); return [avant, c.vie.jambe, c.vie.mort]; }); verifier('la terre qui tombe sur elle la blesse', d[1] > d[0], d.join(' '));
}
async function mineur(nav) {
  const { page, A, passer, shot } = await auSol(nav);
  await page.tap('#b-pouvoirs'); await page.tap('#b-pioche'); await passer(0.5);
  verifier('le Marcheur fait naître une pioche', await A(() => window.__univers.corps.choses.objet?.nom) === 'la pioche');
  await A(() => { const c = window.__univers.corps; c.regard.leve = -1; }); const y0 = await A(() => window.__univers.corps.prise.y);
  const t = await A(() => { const c = window.__univers.corps, t0 = performance.now(); let pire = 0; for (let k = 0; k < 14; k++) { if (k === 5) { const p = c.prise, q = c.devantSoi(0.7); p.x = q[0]; p.z = q[1]; } c.prise.agir('creuser'); for (let i = 0; i < 40; i++) { const a = performance.now(); window.__univers.avancer(1 / 30); pire = Math.max(pire, performance.now() - a); } } return { t: performance.now() - t0, pire }; });
  const m = await A(() => { const c = window.__univers.corps, k = c.chantiers.la[0]; return { bas: Math.min(...[...k.f.colonnes.values()].filter((o) => o.touchee).map((o) => o.l.at(-1).h - o.H)), couches: [...c.couches] }; });
  verifier('ses coups ouvrent même la roche', m.couches.some((x) => /gneiss|granite|basalte|gres|calcaire|schiste/.test(x)) || m.bas < -2.5, JSON.stringify({ ...m, ...t })); await shot('mineur');
  // L'eau du sol remplit le fond.
  await A(() => { const f = window.__univers.corps.chantiers.la[0].f; f.nappe = window.__univers.corps.prise.y - 0.6; }); await A(() => { const c = window.__univers.corps; c.chantiers.la[0].f.nappe = Math.min(...[...c.chantiers.la[0].f.colonnes.values()].filter((o) => o.touchee).map((o) => o.l.at(-1).h)) + 1; }); await passer(20);
  verifier('sous la nappe, l’eau entre', await A(() => window.__univers.corps.chantiers.la[0].f.eau !== null)); await shot('puits');
  // Parti loin puis revenu : le trou est resté.
  const la = await A(() => { const c = window.__univers.corps, k = c.chantiers.la[0]; return { n: k.f.version, l: k.l }; });
  await A((l) => { const { marcheur } = window.__univers; marcheur.poser({ latitude: l.latitude, longitude: l.longitude + 3e-4 }); }, la.l); await passer(0.5); const loin = await A(() => window.__univers.corps.chantiers.la[0]?.groupe.visible);
  await A((l) => window.__univers.marcheur.poser(l), la.l); await passer(0.5); verifier('parti loin, le trou ne se voit plus ; revenu, il est là', !loin && await A(() => window.__univers.corps.chantiers.la[0]?.groupe.visible));
  // Des étais de bûches et de planches portent une voûte trop large ; ôtés, elle tombe.
  const et = await A(() => { const c = window.__univers.corps, p = c.prise, av = (s) => { for (let i = 0; i < s * 30; i++) window.__univers.avancer(1 / 30); }; c.choses.ranger(); p.x += 14; p.y = c.fond(p.x, p.z); const Y = p.y, k = c.chantiers.fouille(p.x, p.z, c.marche.lieu), [X, Z] = [p.x, p.z];
    for (let a = -1; a <= 1; a += 0.25) for (let b = -1; b <= 1; b += 0.25) for (const h of [-1.9, -1.5, -1.2]) k.f.enlever(X + a - k.X, Y + h, Z + b - k.Z, 0.4);
    p.y = Y - 2.2; p.y = c.fond(p.x, p.z); const haut = c.chantiers.plafond(X, Z, p.y + 0.5) - p.y - 0.06, w = 0.8, n = [], q = [], S = c.structures; for (const x of [-w, w]) for (const z of [-w, w]) { n.push([x, 0, z], [x, haut, z]); const m = n.length; q.push({ m: 'buche', a: m - 2, b: m - 1 }); }
    q.push({ m: 'buche', a: 1, b: 3 }, { m: 'buche', a: 5, b: 7 }, { m: 'buche', a: 1, b: 5 }, { m: 'buche', a: 3, b: 7 }, { m: 'buche', a: 0, b: 3 }, { m: 'buche', a: 4, b: 7 }, { m: 'buche', a: 0, b: 5 }, { m: 'buche', a: 2, b: 7 }, { m: 'planche', a: 1, b: 5, c: 7, d: 3 });
    S.montrer({ nom: 'des étais', noeuds: n, pieces: q }); Object.assign(S.fantome, { x: X, z: Z, y: p.y, cap: 0 }); const f = S.poser(true, 9.81);
    const vide = () => c.chantiers.plafond(X, Z, f.y + 0.4) - f.y; const v0 = vide(); p.x = X - 3; p.y = c.fond(p.x, p.z) ; p.y = Y; av(15); const v1 = vide(), charge = k.f.appuis.reduce((s, a) => s + a.F, 0), debout = f.t.debout; S.retirer(f); k.f.enlever(X - k.X, Y - 1.3, Z - k.Z, 0.35); av(15); return { haut, v0, v1, charge, debout, tombe: k.f.sol(X - k.X, Z - k.Z) - k.f.en(X - k.X, Z - k.Z).H }; });
  verifier('des étais portent la voûte ; ôtés, elle tombe', et.debout && et.charge > 500 && et.v1 > et.haut - 0.1 && et.tombe < -0.3, JSON.stringify(et));
}

(async () => {
  const serveur = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], { cwd: racine, stdio: 'ignore', detached: true });
  try {
    for (let i = 0; i < 50; i++) {
      try { if ((await fetch(`http://localhost:${PORT}/`)).ok) break; } catch { /* pas encore prêt */ }
      await new Promise((r) => setTimeout(r, 200));
    }
    fs.mkdirSync(dossier, { recursive: true });
    const nav = await chromium.launch({ args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
    for (const r of await Promise.allSettled(Object.entries({ choisir, tirer, exploser, canon, labo, distiller, armurerie, epee, forger, lit, lois, architecte, batir, chantier, explorer, sol, marche, ailleurs, humain, feu, etabli, four, cuivre, forge, filon, formes, tabouret, creuser, galerie, mineur, chasse, erosion, courants, pourquoi, gazelle, tete, troupeau, lion, voisins, petits, doigt, telephone }).filter(([n]) => !choix.length || choix.includes(n)).map(([, f]) => f(nav)))) if (r.status === 'rejected') verifier('déroulé complet', false, String(r.reason).slice(0, 400));
    verifier('aucune erreur dans la console', erreurs.length === 0, erreurs.join(' | ').slice(0, 600));
    await nav.close();
  } finally {
    try { process.kill(-serveur.pid); } catch { /* déjà arrêté */ }
  }
  const rates = verifs.filter((v) => !v[1]).length;
  console.log(`${verifs.length - rates}/${verifs.length}`);
  process.exit(rates ? 1 : 0);
})();
