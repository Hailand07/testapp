// Bout en bout de la nouvelle prise en main (personnage.html) : clavier, vrais doigts, deux modes. Suppose le site construit (dist/).
const { spawn } = require('node:child_process');
const path = require('node:path');
const { chromium, devices } = require('playwright');
const PORT = Number(process.env.PORT ?? 4177);
const verifs = [], erreurs = [];
const verifier = (nom, ok, detail = '') => { verifs.push(!!ok); console.log(`${ok ? '✓' : '✗'} ${nom}${detail ? ` (${detail})` : ''}`); };
async function ouvrir(nav, options) {
  const page = await (await nav.newContext(options)).newPage();
  page.on('pageerror', (e) => erreurs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  await page.goto(`http://localhost:${PORT}/personnage.html`); await page.waitForFunction(() => window.__personnage, null, { timeout: 60000 });
  await page.evaluate(() => { window.requestAnimationFrame = () => 0; }); await page.waitForTimeout(150);
  return { page, passer: (s) => page.evaluate((x) => { for (let i = 0; i < x * 50; i++) window.__personnage.salle.vivreImage(0.02); }, s), lire: (f) => page.evaluate(`(() => { const e = __personnage.salle, p = e.prise; return ${f}; })()`) };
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
  await page.tap('[data-mode-de=regarder]');
  const n = await page.locator('#liste button').count(); let tout = n >= 20;
  for (let i = 0; i < n; i++) { await page.evaluate((k) => document.querySelectorAll('#liste button')[k].click(), i); await passer(1.2); tout &&= await lire('Number.isFinite(p.x + p.z + p.cap + e.camera.position.x + e.camera.position.y)'); }
  verifier(`${nom} : les ${n} mouvements se regardent`, tout);
  await page.tap('#b-regler');
  for (const c of ['Femme', 'Enfant', 'Marcheur', 'Homme']) { await page.locator('#corps button', { hasText: c }).tap(); await passer(0.3); }
  verifier(`${nom} : les quatre corps`, await page.locator('#corps [aria-pressed=true]').textContent() === 'Homme');
  verifier(`${nom} : rien ne dépasse`, await page.evaluate(() => document.documentElement.scrollWidth <= innerWidth));
}
(async () => {
  const s = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort'], { cwd: path.join(__dirname, '..'), stdio: 'ignore', detached: true });
  let nav; try {
    for (let i = 0; i < 160; i++) { try { await fetch(`http://localhost:${PORT}/`); break; } catch { await new Promise((r) => setTimeout(r, 250)); } }
    nav = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    await Promise.all([clavier(nav), doigt(nav, 'paysage', 'iPhone 13 landscape'), doigt(nav, 'hauteur', 'iPhone 13')]);
  } catch (e) { erreurs.push(e.message); } finally { await nav?.close(); try { process.kill(-s.pid); } catch { /* déjà fini */ } }
  if (erreurs.length) console.log('Erreurs :', erreurs); const ko = verifs.filter((v) => !v).length + erreurs.length; console.log(ko ? `${ko} échec(s)` : `Tout passe (${verifs.length})`); process.exit(ko ? 1 : 0);
})();
