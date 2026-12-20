import type { Commandes } from '../marcheur/commandes';

/**
 * Version téléphone et tablette : on repère un écran tactile, puis on branche
 * la manette du Marcheur (pouce gauche), le bouton Sauter (pouce droit),
 * le bouton Départ, et le bouton qui ouvre le panneau de l'heure.
 */

export function estTactile(): boolean {
  return matchMedia('(pointer: coarse)').matches || navigator.maxTouchPoints > 0;
}

export function brancherTactile(commandes: Commandes): void {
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
  manette.addEventListener('pointerdown', (e) => {
    doigt = e.pointerId;
    manette.setPointerCapture(e.pointerId);
    manette.classList.add('active');
    placer(e);
    e.preventDefault();
  });
  manette.addEventListener('pointermove', (e) => {
    if (e.pointerId === doigt) placer(e);
  });
  manette.addEventListener('pointerup', relacher);
  manette.addEventListener('pointercancel', relacher);
  manette.addEventListener('lostpointercapture', relacher);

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
