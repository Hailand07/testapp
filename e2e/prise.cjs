// Bout en bout de la prise en main (marcheur.html) : clavier, souris et vrais doigts. Suppose le site construit (dist/).
const { spawn } = require('node:child_process');
const path = require('node:path');
const { chromium, devices } = require('playwright');
const PORT = Number(process.env.PORT ?? 4176);
const verifs = [], erreurs = [];
const verifier = (nom, ok, detail = '') => { verifs.push(!!ok); console.log(`${ok ? '✓' : '✗'} ${nom}${detail ? ` (${detail})` : ''}`); };

async function ouvrir(nav, options) {
  const page = await (await nav.newContext(options)).newPage();
  page.on('pageerror', (e) => erreurs.push(e.message));
  page.on('console', (m) => { if (m.type() === 'error') erreurs.push(m.text()); });
  await page.goto(`http://localhost:${PORT}/marcheur.html`);
  await page.waitForFunction(() => window.__planche);
  const muets = await page.evaluate(() => [...document.querySelectorAll('.rond:not([data-personne])')].filter((b) => !b.querySelector('svg') || !b.getAttribute('aria-label') || b.textContent.trim()).map((b) => b.id || b.title));
  if (muets.length) erreurs.push(`boutons sans dessin ou sans nom : ${muets}`);
  // Le temps n'avance qu'à la demande : le résultat ne dépend pas de la vitesse de la machine.
  await page.evaluate(() => { window.requestAnimationFrame = () => 0; });
  await page.waitForTimeout(150);
  const passer = (s) => page.evaluate((x) => { const e = window.__planche.essai; for (let i = 0; i < x * 40; i++) e.avancer(0.025); }, s);
  const lire = (f) => page.evaluate(`(() => { const e = __planche.essai, p = e.prise; return ${f}; })()`);
  return { page, passer, lire };
}

async function clavier(nav) {
  const { page, passer, lire } = await ouvrir(nav, { viewport: { width: 1000, height: 640 } });
  const tenir = async (t, s) => { await page.keyboard.down(t); await passer(s); await page.keyboard.up(t); };
  verifier('le Ciel inversé par défaut', await page.textContent('#e-titre') === 'Le Ciel inversé');
  const x = await lire('p.x'); await tenir('w', 1);
  verifier('Z avance, et l’aide se retire', await lire('p.x') > x + 1 && await page.isHidden('#v-aide'));
  await passer(0.8); const avant = await lire('[p.x, p.cap]'); await tenir('s', 1);
  verifier('S recule sans se retourner', await lire('p.x') < avant[0] - 0.4 && Math.abs(await lire('p.cap') - avant[1]) < 0.05);
  const l = await lire('e.regard.lacet');
  await page.mouse.move(500, 300); await page.mouse.down(); await page.mouse.move(620, 300, { steps: 4 }); await page.mouse.up();
  await passer(0.5);
  verifier('glisser tourne le regard, pas le corps', Math.abs(await lire('e.regard.lacet') - l) > 0.4 && Math.abs(await lire('p.cap') - avant[1]) < 0.05);
  await passer(1);
  await tenir(' ', 0.2); await passer(0.05); await tenir(' ', 1);
  verifier('Espace deux fois : il vole', await lire("p.milieu") === 'vol' && await lire('p.y') > 2);
  await tenir('c', 4); await passer(0.5);
  verifier('C le ramène au sol', await lire("p.milieu") === 'sol');
  await page.keyboard.press('v'); await passer(1);
  verifier('V : première personne, l’œil dans la tête', await lire('Math.hypot(e.camera.position.x - p.x, e.camera.position.z - p.z)') < 0.4);
  await page.keyboard.press('v'); await passer(1);
  await lire('(p.x = 0, p.z = 0, p.y = 0, e.choses.liste[0].p.set(0.5, 0.1, 0), 1)'); await passer(0.2);
  await page.keyboard.press('e'); await passer(2.2);
  verifier('E ramasse une pierre', await lire('!!e.choses.tenu'));
  await lire('(e.regard.lacet = 1.2, 1)'); await passer(1.2); await page.keyboard.press('f'); await passer(1.8);
  verifier('F la lance', await lire('!e.choses.tenu && Math.hypot(e.choses.liste[0].p.x, e.choses.liste[0].p.z) > 4'), String(await lire('[!!e.choses.tenu, p.action?.nom, e.choses.liste[0].p.toArray(), e.choses.liste[0].etat, e.regard.leve, p.cap, p.x, p.z]')));
  // Le couteau, la lance, l'arc : on les prend par terre, et le même bouton change d'effet.
  const prendre = async (n) => { await lire(`(() => { const c = e.choses.liste.find((x) => x.o.nom.includes('${n}')); p.x = c.p.x - 0.3; p.z = c.p.z; p.vx = p.vz = 0; e.choses.liste.forEach((q) => { if (q.r > 0.04) q.p.x = -20; }); return 1; })()`); await passer(0.2); await page.keyboard.press('e'); await passer(2.4); return lire(`e.choses.tenu?.o.nom.includes('${n}')`); };
  const bouton = () => page.getAttribute('#b-frapper', 'aria-label');
  const effets = [];
  for (const [n, mot, coup] of [['couteau', 'Poignarder', 'poignarder'], ['lance', 'Piquer', 'piquer']]) { const pris = await prendre(n), dit = await bouton(); await page.keyboard.press('f'); await passer(0.2); effets.push(pris && dit === mot && await lire('p.action?.nom') === coup); await passer(1.5); }
  verifier('le couteau poignarde, la lance pique', effets.every(Boolean), String(effets));
  await lire('(p.x = 0, p.z = 0, p.vx = p.vz = 0, p.cap = 0, e.regard.lacet = -Math.atan2(1.2, 10.5) - 0.02, e.regard.leve = -0.09, 1)'); await passer(0.5);
  await page.keyboard.down('f'); await passer(1.2);
  verifier('F tenu : il vise, la lance prête', await lire("p.vise?.quoi === 'lancer' && p.vise.pret === 1") && await page.isVisible('#viseur') && await bouton() === 'Lancer');
  await page.keyboard.down('a'); await page.keyboard.up('a'); await page.keyboard.down('q'); await passer(0.1); await page.keyboard.up('q'); await page.keyboard.up('f'); await passer(0.5);
  verifier('se protéger fait renoncer', await lire('!p.vise && !!e.choses.tenu'));
  await page.keyboard.down('f'); await passer(1.2); await page.keyboard.up('f'); await passer(2);
  verifier('lâchée, la lance se plante', await lire("!e.choses.tenu && e.choses.liste.find((x) => x.o.nom.includes('lance')).etat") === 'plante');
  verifier('l’arc et ses huit flèches', await prendre('arc') && await bouton() === 'Tirer' && await lire('e.choses.traits') === 8);
  await lire('(p.x = 0, p.z = 0, p.vx = p.vz = 0, 1)'); await passer(0.6);
  // On règle le regard sur la cible, comme le ferait la main, puis on lâche.
  await page.keyboard.down('f'); await passer(1.2);
  await lire("(() => { const c = e.camera.position; e.regard.lacet = Math.atan2(-(1.2 - c.z), 10.35 - c.x); e.regard.leve = Math.atan2(1.15 - c.y, Math.hypot(1.2 - c.z, 10.35 - c.x)); return 1; })()"); await passer(1);
  await lire("(() => { const c = e.camera.position; e.regard.lacet = Math.atan2(-(1.2 - c.z), 10.35 - c.x); e.regard.leve = Math.atan2(1.15 - c.y, Math.hypot(1.2 - c.z, 10.35 - c.x)); return 1; })()"); await passer(0.5);
  await page.keyboard.up('f'); await passer(1.2);
  verifier('la flèche se plante dans la cible, là où l’on visait', await lire("e.choses.traits === 7 && e.choses.liste.some((x) => x.etat === 'plante' && x.o.nom.includes('flèche') && Math.hypot(x.p.y - 1.15, x.p.z - 1.2) < 0.35 && Math.abs(x.p.x - 10.3) < 0.6)"), String(await lire("e.choses.liste.filter((x) => x.etat === 'plante').map((x) => x.p.toArray().map((v) => v.toFixed(2)))")));
  await lire('(p.x = -6, p.z = 6, 1)'); await passer(0.2); await page.keyboard.press('e'); await passer(2.2);
  verifier('E pose ce que l’on tient', await lire('!e.choses.tenu') && await bouton() === 'Frapper');
  // On remet le terrain en ordre : les témoins, effrayés par les armes, étaient partis.
  await lire('(p.x = 0, p.z = 0, p.vx = p.vz = 0, 1)'); await passer(12);
  await lire('(p.x = 1.5, p.z = 0.6, 1)');
  await page.keyboard.press('r'); await passer(16);
  verifier('R : le corps s’endort et un témoin vient veiller', await lire("e.etat === 'esprit' && e.gestes.sommeil === 1") && await lire('Math.min(...e.temoins.map((w) => Math.hypot(w.x - p.x + 0.9 * Math.cos(p.cap), w.z - p.z - 0.9 * Math.sin(p.cap))))') < 1.4);
  const corps = await lire('[p.x, p.z]'), vue = await lire('e.esprit.x'); await tenir('w', 1);
  verifier('le regard part, le corps reste', Math.abs(await lire('e.esprit.x') - vue) > 1 && String(await lire('[p.x, p.z]')) === String(corps));
  await page.keyboard.press('r'); await passer(5);
  verifier('R encore : il se réveille', await lire("e.etat === 'marcheur' && e.gestes.sommeil === 0"));
  verifier('plus de position assise ni de bouton pour se coucher : on dort dans un lit', await page.evaluate(() => !document.querySelector('#b-coucher, [data-posture]')));
  await page.keyboard.press('p'); await page.click('[data-geste=salue]'); await passer(2);
  verifier('P : la roue des poses ; il salue, un témoin répond', await lire("p.posture === 'debout' && e.gestes.libre === 'salue' && e.temoins.some((w) => w.g.libre === 'salue')") && await page.isHidden('#v-posture'));
  await page.click('#b-pouvoirs'); await page.click('#b-visages'); await page.waitForFunction(() => document.querySelectorAll('#v-visages canvas').length === 9);
  verifier('neuf humains, chacun son portrait', await page.evaluate(() => new Set([...document.querySelectorAll('#v-visages canvas')].map((c) => c.toDataURL())).size) === 9); await page.click('[data-personne=femme]'); await passer(1.5);
  verifier('devenir humain : plus de pouvoirs', await page.isHidden('#b-pouvoirs') && await page.isHidden('#b-quitter') && await page.textContent('#e-titre') === 'Femme aux tresses');
  await tenir(' ', 0.2); await passer(0.05); await tenir(' ', 0.1); await passer(1);
  verifier('un humain ne vole pas', await lire("p.milieu") === 'sol');
  await page.click('#b-redevenir'); await passer(1);
  await page.click('#b-pouvoirs'); await page.click('#b-rang'); await page.waitForTimeout(100);
  await page.click('#qui button:nth-child(5)'); await page.click('#jouer'); await passer(1);
  verifier('choisir une autre apparence, puis la mener', await page.textContent('#e-titre') === "L'Astrolabe");
}
async function doigts(nav) {
  for (const [nom, appareil] of [['paysage', devices['iPhone 13 landscape']], ['portrait', devices['iPhone 13']]]) {
    const { page, passer, lire } = await ouvrir(nav, appareil);
    const { width: W, height: H } = page.viewportSize();
    const cdp = await page.context().newCDPSession(page);
    const toucher = (type, ...pts) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y, id]) => ({ x, y, id })) });
    verifier(`${nom} : le manche est là, l’aide ne couvre rien`, await page.isVisible('#manche') && await page.isHidden('#v-aide'));
    const [mx, my] = await page.evaluate(() => { const r = document.getElementById('manche').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; });
    const x = await lire('p.x'), l = await lire('e.regard.lacet');
    await toucher('touchStart', [mx, my, 1]); await toucher('touchMove', [mx, my - 60, 1]); await passer(1); const marche = await lire('p.vitesse'); await toucher('touchMove', [mx, my - 100, 1]); await page.waitForTimeout(120); await passer(1.2);
    verifier(`${nom} : le pouce gauche mène ; passé le bord, il court`, marche > 1 && marche < 2 && await lire('p.vitesse') > 4 && await lire('p.x') > x + 3, JSON.stringify([marche, await lire('[p.vitesse, p.x, p.z, p.cap, e.regard.lacet, p.posture]'), x]));
    await toucher('touchStart', [mx, my - 60, 1], [W * 0.6, H * 0.45, 2]); await toucher('touchMove', [mx, my - 60, 1], [W * 0.6 + 50, H * 0.45, 2]);
    await page.waitForTimeout(120); await passer(0.4);
    verifier(`${nom} : l’autre pouce regarde en même temps`, Math.abs(await lire('e.regard.lacet') - l) > 0.2);
    await toucher('touchEnd'); await passer(1);
    verifier(`${nom} : lâché, il s’arrête`, await lire('p.vitesse') < 0.05);
    const cachent = await page.evaluate(() => { const b = [...document.querySelectorAll('.essai button')].filter((x) => x.offsetParent && !x.closest('.volet')).map((x) => x.getBoundingClientRect()); return b.some((r) => r.left < 0 || r.right > innerWidth || r.bottom > innerHeight || r.height < 44) || b.some((r, i) => b.some((s, j) => j > i && r.left < s.right && s.left < r.right && r.top < s.bottom && s.top < r.bottom)); });
    verifier(`${nom} : boutons entiers, assez grands, jamais l’un sur l’autre`, !cachent);
    const roue = async (b) => { await page.tap(b); const ok = await page.evaluate(() => { const r = [...document.querySelectorAll('.roue:not([hidden]) .rond')].map((x) => x.getBoundingClientRect()); return r.length > 3 && r.every((q, i) => q.left >= 0 && q.top >= 0 && q.right <= innerWidth && q.bottom <= innerHeight && q.width >= 44 && r.every((s, j) => j <= i || Math.hypot(q.x + q.width / 2 - s.x - s.width / 2, q.y + q.height / 2 - s.y - s.height / 2) >= (q.width + s.width) / 2)); }); await page.tap('.roue:not([hidden]) [data-fermer]'); return ok; };
    verifier(`${nom} : les roues tiennent dans l’écran`, await (async () => { await page.tap('#b-menu'); return roue('#b-posture'); })() && await roue('#b-pouvoirs'));
    await page.tap('#b-pouvoirs'); await page.tap('#b-visages'); await page.waitForFunction(() => document.querySelectorAll('#v-visages canvas').length === 9);
    verifier(`${nom} : les neuf visages tiennent dans l’écran, chacun son nom`, await page.evaluate(() => { const B = [...document.querySelectorAll('#v-visages button')], r = B.map((b) => b.getBoundingClientRect()); return new Set(B.map((b) => b.getAttribute('aria-label'))).size === 10 && r.every((q, i) => q.left >= 0 && q.top >= 0 && q.right <= innerWidth && q.bottom <= innerHeight && q.width >= 44 && r.every((o, j) => j <= i || Math.hypot(o.x + o.width / 2 - q.x - q.width / 2, o.y + o.height / 2 - q.y - q.height / 2) > (o.width + q.width) / 2 - 1)); }));
    await page.tap('#v-visages [data-fermer]');
    await page.tap('#b-courir'); const r0 = await lire('p.x'); await toucher('touchStart', [mx, my, 1]); await toucher('touchMove', [mx, my - 30, 1]); await passer(1); await toucher('touchEnd');
    verifier(`${nom} : le bouton Courir`, Math.abs(await lire('p.x') - r0) + Math.abs(await lire('p.vz')) > 2); await page.tap('#b-courir'); await passer(1);
    await page.tap('#b-sauter'); await passer(1.5); await page.tap('#b-baisser'); await passer(1.5);
    verifier(`${nom} : s’accroupir, puis se relever du même bouton`, await lire('p.posture') === 'accroupi' && await (async () => { await page.tap('#b-baisser'); await passer(1.5); return await lire('p.posture') === 'debout'; })());
    await page.tap('#b-ramper'); await passer(2.5); const c0 = await lire('p.x'), d0 = await lire('p.z');
    await toucher('touchStart', [mx, my, 1]); await toucher('touchMove', [mx, my - 40, 1]); await passer(2); await toucher('touchEnd'); await passer(1);
    verifier(`${nom} : à plat ventre, il rampe`, await lire('p.posture') === 'ventre' && await lire('e.gestes.plat') > 0.9 && Math.hypot(await lire('p.x') - c0, await lire('p.z') - d0) > 0.4);
    await page.tap('#b-sauter'); await passer(6);
    verifier(`${nom} : le bouton du saut le relève`, await lire('p.posture') === 'debout');
    await lire("(e.choses.prendre(e.choses.liste.find((x) => x.o.nom.includes('arc')), p), 1)"); await passer(0.5);
    const [fx, fy] = await page.evaluate(() => { const r = document.getElementById('b-frapper').getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }), l1 = await lire('e.regard.lacet');
    await toucher('touchStart', [fx, fy, 1]); await passer(2); const tendu = await lire('e.choses.tension'); await toucher('touchMove', [fx - 60, fy, 1]); await page.waitForTimeout(120); await passer(0.4); const l2 = await lire('e.regard.lacet'); await toucher('touchEnd'); await passer(0.3);
    verifier(`${nom} : le même pouce tend l’arc, vise en glissant et tire`, tendu > 0.9 && Math.abs(l2 - l1) > 0.1 && await lire('e.choses.traits') === 7, `${tendu} ${l2 - l1}`);
    await lire('(p.x = -14, p.z = -14, p.vx = p.vz = 0, 1)'); await passer(0.3);
    verifier(`${nom} : la roue des poses reste, même loin de tous`, await page.isVisible('#b-poses'));
  }
}
(async () => {
  const serveur = spawn('npx', ['vite', 'preview', '--port', String(PORT), '--strictPort', '--bypass-lock'], { cwd: path.join(__dirname, '..'), stdio: 'ignore', detached: true });
  let nav;
  try {
    for (let i = 0; i < 50; i++) { if (await fetch(`http://localhost:${PORT}/marcheur.html`).then((r) => r.ok, () => false)) break; await new Promise((r) => setTimeout(r, 200)); }
    nav = await chromium.launch({ args: ['--use-gl=swiftshader', '--enable-unsafe-swiftshader'] });
    await Promise.all([clavier(nav), doigts(nav)]);
    verifier('aucune erreur', !erreurs.length, erreurs.slice(0, 2).join(' | '));
  } catch (e) { verifier('déroulé', false, e.message.slice(0, 400)); } finally { await nav?.close(); try { process.kill(-serveur.pid); } catch { /* déjà arrêté */ } }
  console.log(`${verifs.filter(Boolean).length}/${verifs.length}`);
  process.exit(verifs.every(Boolean) ? 0 : 1);
})();
