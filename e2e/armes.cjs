// Bout en bout de la vitrine des armes (armes.html) : souris, vrais doigts, trois formats. Suppose le site construit (dist/, ou DIST).
const { spawn } = require('node:child_process'); const path = require('node:path'); const { chromium, devices } = require('playwright');
const PORT = Number(process.env.PORT ?? 4178), CAPT = process.env.CAPTURES, verifs = [], erreurs = [];
const verifier = (nom, ok, detail = '') => { verifs.push(!!ok); console.log(`${ok ? '✓' : '✗'} ${nom}${detail ? ` (${detail})` : ''}`); };
async function essayer(nav, nom, options) {
  const page = await (await nav.newContext(options)).newPage(); page.on('pageerror', (e) => erreurs.push(e.message)); page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  await page.goto(`http://localhost:${PORT}/armes.html`); await page.waitForFunction(() => window.__armes, null, { timeout: 30000 }); await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
  const etat = () => page.evaluate(() => __armes.etat()), passer = (s) => page.evaluate((x) => __armes.passer(x), s), photo = async (n) => { if (CAPT) await page.screenshot({ path: path.join(CAPT, `${nom}_${n}.png`) }); };
  const regler = (id, v) => page.evaluate(([i, x]) => { const o = document.getElementById(i); o.value = x; o.dispatchEvent(new Event('input')); }, [id, v]), tenir = () => page.evaluate(() => [...document.querySelectorAll('button, input, header, #piece')].filter((b) => b.checkVisibility() && !b.closest('#liste')).every((b) => { const r = b.getBoundingClientRect(); return r.left >= 0 && r.top >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1; }));
  const toucher = (x, y) => (options.hasTouch ? page.touchscreen.tap(x, y) : page.mouse.click(x, y));
  await passer(1); await photo('entiere');
  for (const n of ['pistolet', 'barillet', 'mitraillette', 'assaut', 'fusil', 'precision', 'double']) { await page.locator(`#a-${n}`)[options.hasTouch ? 'tap' : 'click'](); await passer(0.1); if ((await etat()).choix !== n) verifier(`${nom} : ${n}`, false); }
  verifier(`${nom} : les sept armes s’affichent`, (await etat()).choix === 'double');
  await page.locator('#a-assaut')[options.hasTouch ? 'tap' : 'click'](); await regler('ouvre', 1); await passer(2); verifier(`${nom} : le curseur l’ouvre`, (await etat()).ouvert === 1); await photo('ouverte');
  // Toutes les pièces tiennent à l'écran ; on touche le chargeur.
  const ou = await page.evaluate(() => Array.from({ length: __armes.etat().pieces }, (_, i) => __armes.ou(i))), t = options.viewport; verifier(`${nom} : chaque pièce est visible`, ou.every(([x, y]) => x > 0 && x < t.width && y > 0 && y < t.height));
  await toucher(...ou[12]); await passer(1); const s = await page.locator('#piece h2').textContent(); verifier(`${nom} : toucher une pièce la nomme`, s === 'le chargeur', s); verifier(`${nom} : rien ne sort de l’écran`, await tenir()); await photo('piece');
  await page.click('#p-apres'); verifier(`${nom} : pièce suivante`, (await etat()).seule === 13); await page.click('#p-fermer'); await regler('ouvre', 0); await passer(1.5); verifier(`${nom} : elle se referme`, (await etat()).ouvert === 0 && (await etat()).seule === -1);
  await page.click('#b-finition'); await page.click('#t-fer'); await regler('usure', 0.9); await passer(0.3); verifier(`${nom} : fer, usé`, (await etat()).metal === 'fer' && (await etat()).usure === 0.9 && await tenir()); await photo('usee');
  const petits = await page.evaluate(() => [...document.querySelectorAll('button')].filter((b) => b.checkVisibility() && (b.offsetWidth < 44 || b.offsetHeight < 44)).map((b) => b.id)); verifier(`${nom} : tout se touche du pouce`, !petits.length, petits.join());
  const l = (await etat()).lacet, [cx, cy] = [t.width / 2, t.height * (t.height > t.width ? 0.55 : 0.4)]; if (options.hasTouch) { const c = await page.context().newCDPSession(page), d = (type, P) => c.send('Input.dispatchTouchEvent', { type, touchPoints: P.map(([x, y], id) => ({ x, y, id })) }); await d('touchStart', [[cx - 40, cy]]); await d('touchMove', [[cx + 40, cy]]); await d('touchEnd', []); await page.waitForTimeout(150); verifier(`${nom} : le doigt la tourne`, Math.abs((await etat()).lacet - l) > 0.4); await d('touchStart', [[cx - 40, cy], [cx + 40, cy]]); await d('touchMove', [[cx - 80, cy], [cx + 80, cy]]); await d('touchEnd', []); } else { await page.mouse.move(cx, cy); await page.mouse.down(); await page.mouse.move(cx + 80, cy, { steps: 4 }); await page.mouse.up(); verifier(`${nom} : la souris la tourne`, Math.abs((await etat()).lacet - l) > 0.4); await page.mouse.wheel(0, -400); }
  await page.waitForTimeout(200); verifier(`${nom} : on s’approche`, (await etat()).zoom > 1.2, (await etat()).zoom.toFixed(2)); verifier(`${nom} : un geste ferme le panneau`, !(await page.isVisible('#finition')));
}
(async () => {
  const serveur = spawn('npx', ['vite', 'preview', '--outDir', process.env.DIST ?? 'dist', '--port', String(PORT), '--strictPort'], { cwd: path.join(__dirname, '..'), stdio: 'ignore', detached: true });
  const nav = await chromium.launch();
  try { for (let i = 0; i < 50; i++) { try { await fetch(`http://localhost:${PORT}/`); break; } catch { await new Promise((r) => setTimeout(r, 200)); } }
    const tel = { ...devices['iPhone 13'], defaultBrowserType: undefined };
    await essayer(nav, 'ordinateur', { viewport: { width: 1200, height: 700 } }); await essayer(nav, 'paysage', { ...tel, viewport: { width: 844, height: 390 } }); await essayer(nav, 'portrait', { ...tel, viewport: { width: 390, height: 760 } });
    verifier('aucune erreur', !erreurs.length, erreurs.slice(0, 3).join(' | '));
  } finally { await nav.close(); try { process.kill(-serveur.pid); } catch { /* déjà arrêté */ } }
  console.log(`${verifs.filter(Boolean).length}/${verifs.length}`); process.exit(verifs.every(Boolean) ? 0 : 1);
})();
