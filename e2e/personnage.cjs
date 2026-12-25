// Bout en bout de la nouvelle prise en main (personnage.html) : clavier, vrais doigts, deux modes. Suppose le site construit (dist/).
const { spawn } = require('node:child_process');
const path = require('node:path');
const { chromium, devices } = require('playwright');
const PORT = Number(process.env.PORT ?? 4177);
const verifs = [], erreurs = [];
const verifier = (nom, ok, detail = '') => { verifs.push(!!ok); console.log(`${ok ? '✓' : '✗'} ${nom}${detail ? ` (${detail})` : ''}`); };
async function ouvrir(nav, options, ancre = '') {
  const page = await (await nav.newContext(options)).newPage();
  page.on('pageerror', (e) => erreurs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  await page.goto(`http://localhost:${PORT}/personnage.html${ancre}`); await page.waitForFunction(() => window.__personnage, null, { timeout: 60000 });
  await page.evaluate(() => { window.requestAnimationFrame = () => 0; }); await page.waitForTimeout(150);
  return { page, passer: (s) => page.evaluate((x) => { for (let i = 0; i < x * 50; i++) window.__personnage.salle.vivreImage(0.02); }, s), lire: (f) => page.evaluate(`(() => { const e = __personnage.salle, p = e.prise; return ${f}; })()`) };
}
/** En pleine course, puis l'arme encore à l'étui : du doigt sur la détente au départ du coup, et ce que fait la main pendant ce temps. */
async function vite(nav) {
  const { page, passer, lire } = await ouvrir(nav, { viewport: { width: 1000, height: 640 } });
  const tirer = () => page.evaluate(() => { const e = __personnage.salle, P = e.porteur, k = P.arme?.M.restent, DT = 0.01, V = []; let t = 0, a = null; P.appuyer(); while (t < 2 && !(P.arme && P.arme.M.restent < (k ?? P.arme.M.tir.coups))) { e.vivreImage(DT); t += DT; const p = P.arme?.p.clone().sub(e.prise); if (p && a) V.push(p.distanceTo(a) / DT); a = p; } P.relacher(); let saut = 0; for (let i = 1; i < V.length; i++) saut = Math.max(saut, Math.abs(V[i] - V[i - 1])); return { t, v: Math.max(...V), saut }; });
  const dit = (x) => `${x.t.toFixed(2)} s, main ${x.v.toFixed(1)} m/s, saut ${x.saut.toFixed(1)} m/s`;
  await page.click('#armes [aria-label="Le pistolet"]'); await passer(1); await page.keyboard.down('w'); await page.keyboard.down('Shift'); await passer(2);
  const c = await tirer(), v = await lire('p.vitesse'); verifier('en pleine course, le coup part en moins de 0,3 s, sans à-coup', v > 4 && c.t < 0.3 && c.v < 8 && c.saut < 2, dit(c));
  await page.keyboard.up('w'); await page.keyboard.up('Shift'); await passer(2); await page.evaluate(() => __personnage.salle.porteur.prendre(null)); await passer(1.5);
  await page.evaluate(() => __personnage.salle.porteur.prendre('pistolet')); await passer(0.04); const d = await tirer(); verifier('dégainer et tirer, d’un seul geste, en moins de 0,6 s', d.t < 0.6 && d.v < 8 && d.saut < 2, dit(d));
}
/** L'essai Blender : l'ancien corps et le nouveau, le même geste au même instant ; puis on joue avec le nouveau. */
async function comparer(nav, nom, options, essai = 'blender') {
  const { page } = await ouvrir(nav, options, `#${essai}`), [A, B] = essai === 'barbu' ? ['Le nôtre', 'Le barbu'] : ['Avant', 'Blender']; nom = `${nom}, ${essai}`;
  const images = (n) => page.evaluate((n) => { for (let i = 0; i < n; i++) __personnage.dessiner(0.03); }, n);
  await images(8); verifier(`${nom} : deux corps côte à côte`, await page.evaluate(() => document.body.hasAttribute('data-deux') && __personnage.salle.lisse && document.querySelector('.titre').getBoundingClientRect().width > 0));
  verifier(`${nom} : rien ne dépasse, boutons assez grands`, await page.evaluate(() => [...document.querySelectorAll('#version button, .titre, #matieres button')].every((e) => { const r = e.getBoundingClientRect(); return !r.width || r.left >= 0 && r.right <= innerWidth && (e.className === 'titre' || r.height >= 44); })));
  const choisir = (t) => page.evaluate((t) => [...document.querySelectorAll('#version button')].find((b) => b.textContent === t).click(), t);
  await choisir(A); await images(2); const avant = await page.evaluate((e) => !document.body.hasAttribute('data-deux') && !__personnage.salle.autre && (e === 'barbu' || !__personnage.salle.lisse), essai);
  await choisir(B); await images(2); verifier(`${nom} : l’un, l’autre, ou les deux`, avant && await page.evaluate((e) => !document.body.hasAttribute('data-deux') && __personnage.salle.lisse && (e !== 'barbu' || __personnage.salle.autre === 'barbu'), essai));
  if (essai === 'barbu') { const corps = () => page.evaluate(() => { const { f, e } = __personnage.salle.etre('homme'); return `${e.corps.nom} ${f.constructor.name} ${e.pliage.facettes.length}`; }), a = await corps(); await page.evaluate(() => document.querySelectorAll('#matieres button')[1].click()); await images(2); const b = await corps(); verifier(`${nom} : en photo, puis plié`, a.startsWith('barbu') && b.startsWith('barbu') && a !== b, `${a} / ${b}`); }
  verifier(`${nom} : les armes ne couvrent pas le choix`, await page.evaluate(() => { const [a, b, m] = ['#armes', '#version', '#matieres'].map((q) => document.querySelector(q).getBoundingClientRect()), touche = (x, y) => x.width && y.width && x.left < y.right && y.left < x.right && x.top < y.bottom && y.top < x.bottom; return !touche(a, b) && !touche(a, m) && !touche(b, m); }));
}
async function clavier(nav) {
  const { page, passer, lire } = await ouvrir(nav, { viewport: { width: 1000, height: 640 } });
  await page.keyboard.down('w'); await passer(1.5); const v = await lire('p.vitesse');
  verifier('Z : il marche, il ne court pas', v > 1.3 && v < 2, v.toFixed(2));
  await page.keyboard.down('Shift'); await passer(2); verifier('Maj : il court', await lire('p.vitesse') > 5); await page.keyboard.up('Shift'); await page.keyboard.up('w'); await passer(2.5);
  verifier('il s’arrête', await lire('p.vitesse') < 0.05);
  const c = await lire('p.cap'), tourne = (d) => `Math.abs(Math.atan2(Math.sin(p.cap - ${d}), Math.cos(p.cap - ${d})))`;
  await page.keyboard.down('s'); await passer(1.5); verifier('S : il recule sans se retourner', await lire('p.allure') < -0.9 && await lire(tourne(c)) < 0.05);
  // À reculons, l'œil libre part à gauche ; d'un coup il fonce, en regardant derrière lui.
  await page.keyboard.down('Alt'); await page.mouse.move(700, 300); await page.mouse.down(); await page.mouse.move(400, 300, { steps: 6 }); await passer(0.4);
  verifier('Alt : l’œil tourne, le corps non', Math.abs(await lire('e.regard.lacet') - c) > 0.8 && await lire(tourne(c)) < 0.05 && await lire('p.allure') < -0.9);
  await page.keyboard.up('s'); await page.keyboard.down('w'); await page.keyboard.down('Shift'); await page.mouse.move(100, 300, { steps: 6 }); await passer(0.9);
  verifier('d’un coup il fonce, en regardant derrière', await lire('p.allure') > 3.5 && await lire(tourne(c)) < 0.08 && Math.abs(await lire('e.regard.lacet') - c) > 1.6);
  await page.mouse.up(); await page.keyboard.up('Alt'); await passer(1); verifier('Alt lâché : la vue revient devant', Math.abs(await lire('Math.sin((e.regard.lacet - p.cap) / 2)')) < 0.03);
  await page.keyboard.up('Shift'); await page.keyboard.up('w'); await passer(2.5);
  const c2 = await lire('p.cap'); await page.keyboard.down('d'); await passer(1.2); verifier('D : de côté, face au regard', await lire('p.vitesse') > 0.9 && await lire(tourne(c2)) < 0.05); await page.keyboard.up('d'); await passer(1);
  await page.keyboard.down('c'); await passer(0.1); await page.keyboard.up('c'); await page.keyboard.down('w'); await passer(1.5); const b0 = await lire('p.vitesse'); await page.keyboard.down('Shift'); await passer(1.5);
  verifier('baissé, Maj presse le pas sans le relever', await lire('p.posture') === 'accroupi' && await lire('p.vitesse') > b0 * 1.15, (await lire('p.vitesse')).toFixed(2)); await page.keyboard.up('Shift'); await page.keyboard.up('w'); await page.keyboard.down('c'); await passer(0.1); await page.keyboard.up('c'); await passer(2);
  // La distance choisie : la course éloigne un peu l'œil, l'arrêt le ramène.
  const loin = 'Math.hypot(e.place.x - p.x, e.place.z - p.z)', pose = await lire(loin); await page.keyboard.down('w'); await page.keyboard.down('Shift'); await passer(2.5); const lance = await lire(loin); await page.keyboard.up('Shift'); await page.keyboard.up('w'); await passer(3);
  verifier('lancé, l’œil recule ; arrêté, il revient à la distance choisie', lance > pose + 0.3 && Math.abs(await lire(loin) - pose) < 0.03, `${pose.toFixed(2)}, ${lance.toFixed(2)}, ${(await lire(loin)).toFixed(2)}`);
  // D'une vue à l'autre : l'œil ne voit jamais l'intérieur de son corps, ni sa propre tête.
  const vu = '(() => { const f = e.etre(e.nomCorps).f, q = f.vus[0]; return !q.m.visible ? "ombre" : q.m.geometry.drawRange.count === Infinity ? "entier" : "sans tete"; })()'; let propre = true;
  for (const v of [1, 0]) { await page.keyboard.press('v'); for (let i = 0; i < 30; i++) { await passer(0.02); if (await lire(loin) < 0.4) propre &&= await lire(vu) !== 'entier'; } verifier(v ? 'par ses yeux, son corps n’a pas de tête' : 'de derrière, il est entier', await lire(vu) === (v ? 'sans tete' : 'entier')); }
  verifier('entre les deux vues, rien ne se traverse', propre);
  await page.keyboard.press('v'); await passer(1); const d = await lire('p.cap'); await page.keyboard.down('s'); await passer(1); await page.keyboard.up('s');
  verifier('par ses yeux, S recule sans se retourner', await lire('p.allure') < 0 && Math.cos(await lire('p.cap') - d) > 0.99);
}
/** Une arme en main, au clavier et à la souris. */
async function arme(nav) {
  const { page, passer, lire } = await ouvrir(nav, { viewport: { width: 1000, height: 640 } }, '#longues'), P = 'e.porteur', touche = async (k, s = 0.1) => { await page.keyboard.down(k); await passer(s); await page.keyboard.up(k); };
  verifier('arme : mains libres au départ', await lire(`!${P}.arme`));
  await page.click('#armes [aria-label="Le fusil d’assaut"]'); await passer(1.5); verifier('arme : elle est dans ses mains', await lire(`${P}.enMain && ${P}.sortie === 1`));
  await page.mouse.move(600, 400); await page.mouse.down({ button: 'right' }); await passer(0.6); verifier('arme : clic droit, il met en joue', await lire(`${P}.joue === 1 && ${P}.mire === 1`));
  // Il se tourne vers la première cible et tire : elle bascule.
  await page.evaluate(() => { const e = __personnage.salle, p = e.prise; e.regard.lacet = Math.atan2(-(-2.2 - p.z), 9 - p.x); e.regard.leve = 0; }); await passer(0.8);
  await page.evaluate(() => { const e = __personnage.salle; for (let i = 0; i < 40; i++) { const t = e.tir(), b = e.porteur.arme.bouche, d = Math.hypot(9 - b.x, -2.2 - b.z); e.regard.leve += Math.atan2(1.3 - b.y, d) - t.angle; e.regard.lacet += Math.atan2(2.2 + b.z, 9 - b.x) - t.cap; e.vivreImage(0.02); } });
  const m0 = await lire(`${P}.arme.M.restent`); await touche('f', 0.3); await passer(0.2); const m1 = await lire(`${P}.arme.M.restent`); verifier('arme : F tenu, une rafale part', m0 - m1 >= 2, `${m0} puis ${m1}`);
  verifier('arme : la cible touchée bascule', await page.evaluate(() => { for (let i = 0; i < 20; i++) __personnage.dessiner(0.02); return __personnage.cibles[0].a > 0.5; }));
  await page.mouse.up({ button: 'right' }); await touche('r'); await passer(1); const pendant = await lire(`${P}.recharge`); await passer(2); verifier('arme : R recharge', pendant > 0 && await lire(`${P}.arme.M.restent`) === m0);
  await page.keyboard.down('w'); await page.keyboard.down('Shift'); await passer(2); verifier('arme : il court, l’arme baissée', await lire('p.vitesse') > 4 && await lire(`${P}.joue`) === 0); await page.keyboard.up('Shift'); await page.keyboard.up('w'); await passer(2);
  await touche('n'); await passer(2.5); await page.mouse.down({ button: 'right' }); await passer(0.6); const c0 = await lire(`${P}.arme.M.restent`); await touche('f'); verifier('arme : il tire à plat ventre', await lire('p.posture') === 'ventre' && await lire(`${P}.arme.M.restent`) < c0); await page.mouse.up({ button: 'right' }); await touche('n'); await passer(2.5);
  await touche('7'); await passer(3); await page.mouse.down({ button: 'right' }); await passer(0.8); const l = await lire(`[${P}.arme.n, Math.round(e.camera.fov), ${P}.lunette, !document.getElementById('lunette').hidden, p.posture]`); verifier('arme : la lunette grossit', l[0] === 'precision' && l[1] < 20 && l[3], l.join(' ')); await page.mouse.up({ button: 'right' }); await passer(0.8); verifier('arme : lunette quittée', await lire('e.camera.fov') > 40 && await lire(`document.getElementById('lunette').hidden`));
  await touche('1'); await passer(2); verifier('arme : rangée, elle pend dans son dos', await lire(`!${P}.enMain && !!${P}.arme && ${P}.sortie === 0`) && !(await page.evaluate(() => document.body.hasAttribute('data-arme'))));
  const sept = ['pistolet', 'barillet', 'mitraillette', 'assaut', 'fusil', 'precision', 'double']; for (let i = 2; i < 9; i++) { await touche(String(i)); await passer(2.6); const k = await lire(`${P}.arme.M.restent`); await touche('f', 0.4); await passer(i < 4 ? 0.5 : 0.2); verifier(`arme ${i - 1} : prise, elle tire`, await lire(`${P}.arme.n`) === sept[i - 2] && await lire(`${P}.enMain && ${P}.arme.M.restent`) < k); }
}
async function doigt(nav, nom, appareil) {
  const { page, passer, lire } = await ouvrir(nav, devices[appareil]);
  const cdp = await page.context().newCDPSession(page), t = async (type, pts) => { await cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id = 1]) => ({ x, y, id })) }); await page.waitForTimeout(120); };
  const b = await page.locator('#manche').boundingBox(), x = b.x + b.width / 2, y = b.y + b.height / 2;
  await t('touchStart', [[x, y]]); await t('touchMove', [[x, y - 26]]); await passer(2);
  const lent = await lire('p.vitesse'); verifier(`${nom} : pousser un peu, un pas lent`, lent > 0.3 && lent < 1.1, lent.toFixed(2));
  await t('touchMove', [[x, y - 54]]); await passer(3);
  const vif = await lire('p.vitesse'); verifier(`${nom} : pousser presque à fond, un pas vif et rien de plus`, vif > lent && vif < 2, vif.toFixed(2));
  await t('touchMove', [[x, y - 72]]); await passer(2); verifier(`${nom} : tout au bord du cercle, il marche encore`, await lire('p.vitesse') < 2);
  await t('touchMove', [[x, y - 92]]); await passer(0.7); verifier(`${nom} : passé le bord, il court aussitôt`, await lire('p.vitesse') > 4, (await lire('p.vitesse')).toFixed(1));
  await t('touchMove', [[x, y - 26]]); await passer(2.5); verifier(`${nom} : revenu dans le cercle, il remarche`, await lire('p.vitesse') < 1.2);
  const cap = await lire('p.cap'); await t('touchMove', [[x, y + 55]]); await passer(1.5); verifier(`${nom} : vers soi, il recule`, await lire('p.allure') < -0.7 && Math.abs(await lire('p.cap') - cap) < 0.05);
  const o = await page.locator('#b-regard').boundingBox(), [ox, oy] = [o.x + o.width / 2, o.y + o.height / 2], l0 = await lire('e.regard.lacet');
  await t('touchStart', [[x, y + 55], [ox, oy, 3]]); for (let i = 1; i < 6; i++) await t('touchMove', [[x, y + 55], [ox - i * 24, oy, 3]]); await passer(0.4);
  verifier(`${nom} : l’œil tenu regarde autour, le corps garde sa route`, Math.abs(await lire('e.regard.lacet') - l0) > 0.8 && Math.abs(await lire('p.cap') - cap) < 0.05 && await lire('p.allure') < -0.7);
  const demi = Math.abs(await lire('e.regard.lacet') - l0); verifier(`${nom} : un glissé de 120 pixels regarde droit derrière`, demi > 2.7 && demi < 3.6, demi.toFixed(2));
  await t('touchEnd', [[ox - 120, oy, 3]]); await passer(1); verifier(`${nom} : l’œil lâché, la vue revient`, Math.abs(await lire('e.regard.lacet') - l0) < 0.05);
  await t('touchEnd', []); await passer(3);
  // Les deux pouces posés ensemble, puis un doigt de trop : la distance ne bouge pas.
  const r0 = await lire('e.recul'); { const { width: L, height: H } = page.viewportSize(), A = [x, y - 20], B = [L * 0.6, H * 0.5, 2], C = [L * 0.75, H * 0.4, 4]; await t('touchStart', [A, B]); await t('touchStart', [A, B, C]); await t('touchMove', [[x, y - 60], [L * 0.7, H * 0.5, 2], [L * 0.62, H * 0.3, 4]]); await passer(0.5); verifier(`${nom} : en jouant, aucun doigt ne change la distance`, await lire('e.recul') === r0 && await lire('p.vitesse') > 0.5); await t('touchEnd', [A, B, C]); await passer(3); }
  const { width: L, height: H } = page.viewportSize(); const avant = await lire('e.regard.lacet');
  await t('touchStart', [[L * 0.6, H * 0.45, 2]]); for (let i = 1; i < 6; i++) await t('touchMove', [[L * 0.6 + i * 14, H * 0.45, 2]]); await t('touchEnd', []); await passer(0.6);
  verifier(`${nom} : un doigt à droite tourne la vue`, Math.abs(await lire('e.regard.lacet') - avant) > 0.1);
  await page.tap('#b-oeil'); await passer(0.6); verifier(`${nom} : un bouton passe par ses yeux`, await lire('e.premiere')); await page.tap('#b-oeil'); await passer(0.6);
  await page.tap('#b-sauter'); await passer(0.3); verifier(`${nom} : le bouton saute`, await lire("p.milieu") === 'air' || await lire('p.appel') > 0); await passer(1.5);
  const petits = await page.evaluate(() => [...document.querySelectorAll('button, input')].filter((e) => e.offsetParent).filter((e) => { const r = e.getBoundingClientRect(); return e.type !== 'checkbox' && r.height < 43.5; }).map((e) => e.id || e.textContent));
  verifier(`${nom} : tout se touche`, !petits.length, petits.join(', '));
  verifier(`${nom} : deux armes courtes à essayer`, await page.locator('#armes button').count() === 3);
  await page.tap('#armes [aria-label="Le pistolet"]'); await passer(1.2); await page.tap('#b-garde'); await passer(0.6); verifier(`${nom} : armé, un bouton met en joue`, await page.isVisible('#b-frapper') && await lire('e.porteur.mire') === 1);
  const k0 = await lire('e.porteur.arme.M.restent'); { const f = await page.locator('#b-frapper').boundingBox(); await t('touchStart', [[f.x + f.width / 2, f.y + f.height / 2, 5]]); await passer(0.2); await t('touchEnd', []); await passer(0.2); } verifier(`${nom} : armé, un bouton tire`, await lire('e.porteur.arme.M.restent') === k0 - 1);
  const gene = await page.evaluate(() => { const B = [...document.querySelectorAll('button, #manche')].filter((e) => e.offsetParent && e.id !== 'viseur').map((e) => [e.id || e.title || e.textContent, e.getBoundingClientRect()]).filter(([, r]) => r.width), out = []; B.forEach(([n, a], i) => { if (a.left < -1 || a.right > innerWidth + 1 || a.bottom > innerHeight + 1) out.push(n + ' dehors'); B.slice(i + 1).forEach(([o, b]) => { if (Math.min(a.right, b.right) - Math.max(a.left, b.left) > 3 && Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top) > 3 && Math.hypot((a.left + a.right - b.left - b.right) / 2, (a.top + a.bottom - b.top - b.bottom) / 2) < (a.width + b.width) / 2 - 2) out.push(`${n} / ${o}`); }); }); return out; });
  verifier(`${nom} : armé, aucun bouton n’en couvre un autre`, !gene.length, gene.join(', ')); if (process.env.IMAGES) { await page.evaluate(() => __personnage.dessiner(0.02)); await page.screenshot({ path: `${process.env.IMAGES}/${nom}.png` }); }
  await page.tap('[data-mode-de=regarder]'); const na = await page.locator('#liste button').count(); let armes = na === 19;
  for (let i = 0; i < na; i++) { await page.evaluate((k) => document.querySelectorAll('#liste button')[k].click(), i); await passer(1.2); armes &&= await lire('Number.isFinite(p.x + e.porteur.arme.bouche.x + e.camera.position.y)'); } verifier(`${nom} : les ${na} mouvements armés`, armes);
  await page.evaluate(() => document.querySelector('#armes button').click()); await passer(1);
  const n = await page.locator('#liste button').count(); let tout = n >= 20;
  for (let i = 0; i < n; i++) { await page.evaluate((k) => document.querySelectorAll('#liste button')[k].click(), i); await passer(1.2); tout &&= await lire('Number.isFinite(p.x + p.z + p.cap + e.camera.position.x + e.camera.position.y)'); }
  verifier(`${nom} : les ${n} mouvements se regardent`, tout);
  await page.tap('#b-regler');
  for (const c of ['Femme', 'Enfant', 'Marcheur', 'Homme']) { await page.locator('#corps button', { hasText: c }).tap(); await passer(0.3); }
  verifier(`${nom} : les quatre corps`, await page.locator('#corps [aria-pressed=true]').textContent() === 'Homme');
  verifier(`${nom} : rien ne dépasse`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}
(async () => {
  const s = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], { cwd: path.join(__dirname, '..'), stdio: 'ignore', detached: true });
  let nav; try {
    for (let i = 0; i < 160; i++) { try { await fetch(`http://localhost:${PORT}/`); break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
    nav = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    await Promise.all([clavier(nav).then(() => vite(nav)), arme(nav), doigt(nav, 'paysage', 'iPhone 13 landscape'), doigt(nav, 'hauteur', 'iPhone 13')]);
    await Promise.all([comparer(nav, 'écran', { viewport: { width: 1000, height: 640 } }), comparer(nav, 'téléphone couché', devices['iPhone 13 landscape']), comparer(nav, 'téléphone debout', devices['iPhone 13'])]);
    await Promise.all([comparer(nav, 'écran', { viewport: { width: 1000, height: 640 } }, 'barbu'), comparer(nav, 'téléphone couché', devices['iPhone 13 landscape'], 'barbu'), comparer(nav, 'téléphone debout', devices['iPhone 13'], 'barbu')]);
  } catch (e) { erreurs.push(e.message); } finally { await nav?.close(); try { process.kill(-s.pid); } catch { /* déjà fini */ } }
  if (erreurs.length) console.log('Erreurs :', erreurs); const ko = verifs.filter((v) => !v).length + erreurs.length; console.log(ko ? `${ko} échec(s)` : `Tout passe (${verifs.length})`); process.exit(ko ? 1 : 0);
})();
