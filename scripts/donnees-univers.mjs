// Prépare les données réelles de l'univers. Usage : node scripts/donnees-univers.mjs <dossier world-atlas> <dossier d3-celestial>
//  - terres.json : contours des terres (Natural Earth 1:50 M, domaine public, via world-atlas), en dixièmes de degré ;
//  - etoiles.json : étoiles visibles à l'œil nu (catalogue Hipparcos via d3-celestial, licence BSD), [ascension, déclinaison, magnitude].
import { readFileSync, writeFileSync } from 'node:fs';
const [wa, dc] = process.argv.slice(2);
const topo = JSON.parse(readFileSync(`${wa}/land-50m.json`, 'utf8'));
const { scale, translate } = topo.transform;
const arcs = topo.arcs.map((arc) => { let x = 0, y = 0; return arc.map(([a, b]) => { x += a; y += b; return [x * scale[0] + translate[0], y * scale[1] + translate[1]]; }); });
const anneaux = [];
const aire = (r) => { let s = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) s += (r[j][0] - r[i][0]) * (r[j][1] + r[i][1]); return Math.abs(s / 2); };
for (const g of topo.objects.land.geometries) for (const poly of g.type === 'Polygon' ? [g.arcs] : g.arcs) for (const an of poly) {
  let pts = [];
  for (const i of an) { const a = i < 0 ? [...arcs[~i]].reverse() : arcs[i]; pts = pts.concat(pts.length ? a.slice(1) : a); }
  if (aire(pts) < 0.25) continue; // les îlots plus petits ne se voient pas à cette précision
  const plat = [];
  for (const [x, y] of pts) { const a = Math.round(x * 10), b = Math.round(y * 10), n = plat.length; if (n && Math.hypot(plat[n - 2] - a, plat[n - 1] - b) < 1.5) continue; plat.push(a, b); }
  if (plat.length >= 8) anneaux.push(plat);
}
writeFileSync('src/univers/donnees/terres.json', JSON.stringify(anneaux));
const st = JSON.parse(readFileSync(`${dc}/data/stars.6.json`, 'utf8')).features.filter((f) => f.properties.mag <= 5).map((f) => [...f.geometry.coordinates.map((v) => +v.toFixed(2)), +f.properties.mag.toFixed(1)]);
writeFileSync('src/univers/donnees/etoiles.json', JSON.stringify(st));
console.log(anneaux.length, 'contours', anneaux.reduce((s, a) => s + a.length / 2, 0), 'points ;', st.length, 'étoiles');
