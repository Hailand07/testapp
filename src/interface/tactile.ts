import type { Commandes } from '../marcheur/commandes';

/** Ce que la vue offre au toucher : tourner et zoomer, sans passer par les contrôles de la souris. */
export interface VueTactile {
  orbiter(dAzimut: number, dPolaire: number): void;
  zoomer(facteur: number): void;
}

/**
 * Version téléphone et tablette : on repère un écran tactile, puis on branche
 * la manette du Marcheur (pouce gauche), le bouton Sauter (pouce droit),
 * le bouton Départ, et le bouton qui ouvre le panneau de l'heure.
 * En marchant, les deux pouces sont indépendants : la moitié gauche de l'écran est à la manette
 * (elle se place là où le pouce se pose), le reste de l'écran tourne la vue (deux doigts : zoom).
 * Chaque doigt est suivi par son identifiant : l'un ne dérange jamais l'autre.
 */

export function estTactile(): boolean {
  return matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
}

/** Garder le doigt même s'il sort de l'élément (sans erreur si le navigateur refuse). */
function capturer(el: HTMLElement, id: number): void {
  try {
    el.setPointerCapture(id);
  } catch {
    /* doigt déjà levé */
  }
}

export function brancherTactile(commandes: Commandes, vue: VueTactile): void {
  const $ = (id: string) => document.getElementById(id) as HTMLElement;
  if (estTactile()) document.body.classList.add('tactile');
  // Un premier toucher suffit aussi (écran hybride, ou détection manquée).
  addEventListener('touchstart', () => document.body.classList.add('tactile'), { once: true, passive: true });

  // --- Manette : on pose le pouce, on pousse dans la direction voulue ---
  const manette = $('manette');
  const bouton = $('manette-bouton');
  let doigt: number | null = null;
  const placer = (e: PointerEvent) => {
    const r = manette.getBoundingClientRect();
    const rayon = r.width / 2;
    let dx = e.clientX - (r.left + rayon);
    let dy = e.clientY - (r.top + rayon);
    const l = Math.hypot(dx, dy);
    const max = rayon * 0.72;
    if (l > max) {
      dx = (dx / l) * max;
      dy = (dy / l) * max;
    }
    bouton.style.transform = `translate(${dx}px, ${dy}px)`;
    // Une petite zone morte au centre, puis la vitesse suit la poussée.
    const k = Math.min(1, l / max);
    const utile = k < 0.12 ? 0 : (k - 0.12) / 0.88;
    const n = l > 1e-6 ? utile / Math.hypot(dx, dy) : 0;
    commandes.manette.dr = dx * n;
    commandes.manette.av = -dy * n;
  };
  const relacher = () => {
    doigt = null;
    bouton.style.transform = '';
    commandes.manette.dr = 0;
    commandes.manette.av = 0;
    manette.classList.remove('active');
  };
  // La zone de la manette : toute la moitié gauche. La manette vient se centrer sous le pouce.
  const zone = $('zone-manette');
  zone.addEventListener('pointerdown', (e) => {
    if (doigt !== null) return;
    doigt = e.pointerId;
    capturer(zone, e.pointerId);
    const r = manette.getBoundingClientRect();
    manette.style.left = `${e.clientX - r.width / 2}px`;
    manette.style.top = `${e.clientY - r.height / 2}px`;
    manette.style.bottom = 'auto';
    manette.classList.add('active');
    placer(e);
    e.preventDefault();
  });
  zone.addEventListener('pointermove', (e) => {
    if (e.pointerId === doigt) placer(e);
  });
  const lacher = (e: PointerEvent) => {
    if (e.pointerId !== doigt) return;
    relacher();
    // Elle retourne à sa place de repos.
    manette.style.left = manette.style.top = manette.style.bottom = '';
  };
  zone.addEventListener('pointerup', lacher);
  zone.addEventListener('pointercancel', lacher);
  zone.addEventListener('lostpointercapture', lacher);

  // --- Tourner la vue : un doigt sur le reste de l'écran ; deux doigts : zoom ---
  const toile = $('toile');
  const regard = new Map<number, { x: number; y: number }>();
  let ecart = 0;
  const enJeu = () => document.body.classList.contains('jeu') && document.body.classList.contains('tactile');
  const distance = () => {
    const [a, b] = [...regard.values()];
    return Math.hypot(a.x - b.x, a.y - b.y);
  };
  toile.addEventListener('pointerdown', (e) => {
    if (!enJeu() || e.pointerType === 'mouse') return;
    regard.set(e.pointerId, { x: e.clientX, y: e.clientY });
    capturer(toile, e.pointerId);
    if (regard.size === 2) ecart = distance();
  });
  toile.addEventListener('pointermove', (e) => {
    const p = regard.get(e.pointerId);
    if (!p || !enJeu()) return;
    if (regard.size === 1) {
      const k = 2.6 / Math.max(320, Math.min(innerWidth, innerHeight * 2));
      vue.orbiter((e.clientX - p.x) * k * 1.6, (e.clientY - p.y) * k);
    }
    p.x = e.clientX;
    p.y = e.clientY;
    if (regard.size === 2) {
      const d = distance();
      if (ecart > 0 && d > 0) vue.zoomer(ecart / d);
      ecart = d;
    }
  });
  const finRegard = (e: PointerEvent) => {
    regard.delete(e.pointerId);
    ecart = regard.size === 2 ? distance() : 0;
  };
  toile.addEventListener('pointerup', finRegard);
  toile.addEventListener('pointercancel', finRegard);
  toile.addEventListener('lostpointercapture', finRegard);

  // --- Sauter, revenir ---
  $('sauter').addEventListener('pointerdown', (e) => {
    e.preventDefault();
    commandes.sauter();
  });
  $('revenir').addEventListener('click', () => commandes.demanderRetour());

  // --- Paysage conseillé : plein écran puis blocage en paysage, là où le navigateur le permet ---
  $('plein-ecran').addEventListener('click', async () => {
    try {
      await document.documentElement.requestFullscreen?.({ navigationUI: 'hide' });
      const o = screen.orientation as ScreenOrientation & { lock?: (o: string) => Promise<void> };
      await o.lock?.('landscape');
    } catch {
      // iPhone : ni plein écran ni blocage possibles depuis une page ; il suffit de tourner le téléphone.
    }
  });
  if (!document.documentElement.requestFullscreen) $('plein-ecran').hidden = true;
  $('rester-portrait').addEventListener('click', () => document.body.classList.add('portrait-ok'));

  // --- Panneau de l'heure (sur petit écran, il est replié derrière un bouton) ---
  const heure = $('bouton-heure');
  heure.addEventListener('click', () => {
    const ouvert = document.body.classList.toggle('heure-ouverte');
    heure.setAttribute('aria-pressed', String(ouvert));
  });
}
