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
  const c = await lire('p.cap'); await page.keyboard.down('s'); await passer(2); await page.keyboard.up('s');
  verifier('S : il se retourne et marche vers nous', Math.cos(await lire('p.cap') - c) < -0.9); await passer(1);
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
  await t('touchMove', [[x, y - 75]]); await passer(3); verifier(`${nom} : à fond vers l’avant et tenu, il court`, await lire('p.vitesse') > 5);
  await t('touchMove', [[x, y - 26]]); await passer(3); verifier(`${nom} : relâcher un peu, il remarche`, await lire('p.vitesse') < 1.2);
  await t('touchMove', [[x + 75, y]]); await passer(1.5); verifier(`${nom} : de côté, à fond, il ne court pas`, await lire('p.vitesse') < 2.2);
  await t('touchEnd', []); await passer(3);
  const ecart = 'Math.abs(Math.atan2(Math.sin(e.regard.lacet - p.cap), Math.cos(e.regard.lacet - p.cap)))';
  const { width: L, height: H } = page.viewportSize(); const avant = await lire('e.regard.lacet');
  await t('touchStart', [[L * 0.6, H * 0.45, 2]]); for (let i = 1; i < 6; i++) await t('touchMove', [[L * 0.6 + i * 14, H * 0.45, 2]]); await t('touchEnd', []); await passer(0.6);
  verifier(`${nom} : un doigt à droite tourne la vue`, Math.abs(await lire('e.regard.lacet') - avant) > 0.1);
  await t('touchStart', [[x, y]]); await t('touchMove', [[x + 38, y - 38]]); await passer(1); await t('touchMove', [[x, y - 40]]); await passer(4); verifier(`${nom} : en marchant, la vue revient derrière lui`, await lire(ecart) < 0.25, (await lire(ecart)).toFixed(2)); await t('touchEnd', []); await passer(1);
  await page.tap('#b-sauter'); await passer(0.3); verifier(`${nom} : le bouton saute`, await lire("p.milieu") === 'air' || await lire('p.appel') > 0); await passer(1.5);
  const petits = await page.evaluate(() => [...document.querySelectorAll('button, input')].filter((e) => e.offsetParent).filter((e) => { const r = e.getBoundingClientRect(); return e.type !== 'checkbox' && r.height < 43.5; }).map((e) => e.id || e.textContent));
  verifier(`${nom} : tout se touche`, !petits.length, petits.join(', '));
  await page.tap('[data-mode-de=regarder]');
  const n = await page.locator('#liste button').count(); let tout = n >= 12;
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
