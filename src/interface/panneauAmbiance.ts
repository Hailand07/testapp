import { MOMENTS, formatHeure, normaliserHeure, type Moment, type ReglagesAmbiance } from '../monde/ambiance';

/**
 * Panneau « Ambiance » : moments de la journée, curseur de l'heure, temps qui passe.
 * Le texte fixe vit dans index.html ; ici on relie les commandes aux réglages.
 */
export interface PanneauAmbiance {
  /** Met l'affichage à jour quand l'heure avance toute seule. */
  afficher(r: ReglagesAmbiance): void;
}

export function brancherPanneau(initial: ReglagesAmbiance, surChangement: (r: ReglagesAmbiance) => void): PanneauAmbiance {
  let r = { ...initial };
  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;
  const curseur = $<HTMLInputElement>('r-heure');
  const boutons = [...document.querySelectorAll<HTMLButtonElement>('[data-moment]')];
  const passe = $<HTMLButtonElement>('passe');

  const plusProche = (h: number): Moment | null => {
    for (const [cle, m] of Object.entries(MOMENTS) as [Moment, (typeof MOMENTS)[Moment]][]) {
      if (Math.abs(normaliserHeure(h - m.heure + 12) - 12) < 0.01) return cle;
    }
    return null;
  };

  const afficher = (x: ReglagesAmbiance) => {
    r = { ...x };
    curseur.value = String(r.heure);
    $('v-heure').textContent = formatHeure(r.heure);
    const actif = plusProche(r.heure);
    for (const b of boutons) b.setAttribute('aria-pressed', String(b.dataset.moment === actif));
    passe.setAttribute('aria-pressed', String(r.passe));
    passe.textContent = r.passe ? 'Arrêter le temps' : 'Laisser passer le temps';
  };

  const changer = (x: ReglagesAmbiance) => {
    afficher(x);
    surChangement(r);
  };

  for (const b of boutons) {
    b.addEventListener('click', () => {
      const m = MOMENTS[b.dataset.moment as Moment];
      if (m) changer({ ...r, heure: m.heure });
    });
  }
  curseur.addEventListener('input', () => changer({ ...r, heure: Number(curseur.value) }));
  passe.addEventListener('click', () => changer({ ...r, passe: !r.passe }));

  const panneau = $('panneau');
  $('replier').addEventListener('click', () => {
    const ouvert = panneau.dataset.ouvert !== 'non';
    panneau.dataset.ouvert = ouvert ? 'non' : 'oui';
    $('replier').setAttribute('aria-expanded', String(!ouvert));
    $('replier').textContent = ouvert ? 'Ouvrir' : 'Replier';
  });

  afficher(r);
  return { afficher };
}
