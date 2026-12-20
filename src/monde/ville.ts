/**
 * Volumes d'ambiance autour du centre : des blocs comme ceux de la Flotte,
 * pour que la lumière et les ombres aient de quoi se poser.
 * Disposition déterministe (même graine, même ville) et sans pièce dans la zone centrale.
 */

export interface Bloc {
  x: number;
  z: number;
  largeur: number;
  profondeur: number;
  hauteur: number;
  rotation: number;
}

/** Générateur pseudo-aléatoire reproductible (mulberry32). */
export function aleatoire(graine: number): () => number {
  let a = graine >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function dispositionVille(graine = 7, nombre = 80, rayonLibre = 22, rayonMax = 90): Bloc[] {
  const r = aleatoire(graine);
  const blocs: Bloc[] = [];
  let essais = 0;
  while (blocs.length < nombre && essais < nombre * 40) {
    essais++;
    const angle = r() * Math.PI * 2;
    const dist = rayonLibre + 3 + r() ** 0.8 * (rayonMax - rayonLibre - 3);
    const largeur = 2.5 + r() * 6;
    const profondeur = 2.5 + r() * 6;
    const hauteur = (1.2 + r() ** 2.2 * 9) * (dist < 35 ? 0.7 : 1);
    const b: Bloc = {
      x: Math.cos(angle) * dist,
      z: Math.sin(angle) * dist,
      largeur,
      profondeur,
      hauteur,
      rotation: Math.round(r() * 3) * (Math.PI / 12),
    };
    const rayonB = Math.hypot(largeur, profondeur) / 2;
    if (Math.hypot(b.x, b.z) - rayonB < rayonLibre) continue;
    const chevauche = blocs.some(
      (o) => Math.hypot(o.x - b.x, o.z - b.z) < rayonB + Math.hypot(o.largeur, o.profondeur) / 2 + 1.2,
    );
    if (!chevauche) blocs.push(b);
  }
  return blocs;
}
