// Prépare les étoiles. Usage : node scripts/donnees-univers.mjs <dossier d3-celestial>
//  - etoiles.json : étoiles visibles à l'œil nu (catalogue Hipparcos via d3-celestial, licence BSD), [ascension, déclinaison, magnitude].
// Le relief de la Terre vient d'outils/relief.py.
import { readFileSync, writeFileSync } from 'node:fs';
const [dc] = process.argv.slice(2);
const st = JSON.parse(readFileSync(`${dc}/data/stars.6.json`, 'utf8')).features.filter((f) => f.properties.mag <= 5).map((f) => [...f.geometry.coordinates.map((v) => +v.toFixed(2)), +f.properties.mag.toFixed(1)]);
writeFileSync('src/univers/donnees/etoiles.json', JSON.stringify(st));
console.log(st.length, 'étoiles');
