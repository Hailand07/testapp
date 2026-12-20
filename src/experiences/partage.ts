import { normaliserScene, type Forme } from '../monde/formes';
import { normaliserLoi, type Loi } from '../lois/lois';

/**
 * Partager une scène (étape 7) : les formes, les lois et les structures (qui sont des formes)
 * tiennent dans un petit texte. On le colle dans un lien (#s=…) ou on le copie tel quel.
 * Tout ce qui est lu passe par `normaliserScene` et `normaliserLoi` : un code abîmé ou malveillant
 * ne donne qu'une scène valable (ou rien), jamais du code exécuté.
 */

export interface Paquet {
  v: 1;
  formes: Forme[];
  lois: Loi[];
}

/** Au-delà, on refuse de lire (un vrai partage pèse quelques kilo-octets). */
const TAILLE_MAX = 400_000;

const versBase64Url = (octets: Uint8Array) => {
  let s = '';
  for (let i = 0; i < octets.length; i += 0x8000) s += String.fromCharCode(...octets.subarray(i, i + 0x8000));
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const depuisBase64Url = (t: string) => {
  const b = atob(t.replace(/-/g, '+').replace(/_/g, '/'));
  const o = new Uint8Array(b.length);
  for (let i = 0; i < b.length; i++) o[i] = b.charCodeAt(i);
  return o;
};

/** Le paquet en un code court, sans caractère gênant dans un lien. */
export function emballer(p: Paquet): string {
  const leger = {
    v: 1,
    // Chiffres arrondis au millimètre : le code reste court.
    f: p.formes.map((f) => ({ ...f, position: f.position.map(arrondi), rotation: f.rotation.map(arrondi) })),
    l: p.lois,
  };
  return versBase64Url(new TextEncoder().encode(JSON.stringify(leger)));
}

const arrondi = (x: number) => Math.round(x * 1000) / 1000;

/** Lit un code, ou un lien qui en contient un (…#s=CODE). null si ce n'est pas une scène. */
export function deballer(texte: string): Paquet | null {
  let t = texte.trim();
  const i = t.indexOf('#s=');
  if (i >= 0) t = t.slice(i + 3);
  else if (t.startsWith('s=')) t = t.slice(2);
  t = t.split(/[&\s]/)[0];
  if (!t || t.length > TAILLE_MAX || !/^[A-Za-z0-9_-]+$/.test(t)) return null;
  let brut: unknown;
  try {
    brut = JSON.parse(new TextDecoder().decode(depuisBase64Url(t)));
  } catch {
    return null;
  }
  if (!brut || typeof brut !== 'object') return null;
  const o = brut as Record<string, unknown>;
  if (o.v !== 1 || !Array.isArray(o.f)) return null;
  const formes = normaliserScene({ version: 1, formes: o.f }).formes;
  const lois = (Array.isArray(o.l) ? o.l : []).map(normaliserLoi).filter((l): l is Loi => !!l).slice(0, 64);
  return { v: 1, formes, lois };
}

/** Le lien complet à partager, à partir de l'adresse de la page. */
export function lienDe(adresse: string, p: Paquet): string {
  return `${adresse.split('#')[0]}#s=${emballer(p)}`;
}
