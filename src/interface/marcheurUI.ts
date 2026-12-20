import type { Marcheur } from '../marcheur/marcheur';

/**
 * Le bouton « Marcher » et la touche M (Échap pour revenir à l'Atelier).
 * Le bandeau de la loi est tenu par le narrateur (voir laboUI.ts).
 */

export interface JeuUI {
  readonly actif: boolean;
  basculer(actif?: boolean): void;
}

export function brancherMarcheurUI(_marcheur: Marcheur, changer: (actif: boolean) => void): JeuUI {
  const $ = (id: string) => document.getElementById(id) as HTMLElement;
  const bouton = $('marcher');
  const bandeau = $('loi');
  let actif = false;

  const ui: JeuUI = {
    get actif() {
      return actif;
    },
    basculer(v = !actif) {
      actif = v;
      bouton.setAttribute('aria-pressed', String(actif));
      bouton.textContent = actif ? 'Construire' : 'Marcher';
      document.body.classList.toggle('jeu', actif);
      bandeau.hidden = !actif;
      (document.activeElement as HTMLElement | null)?.blur?.();
      changer(actif);
    },
  };

  bouton.addEventListener('click', () => ui.basculer());
  addEventListener('keydown', (e) => {
    const cible = e.target as HTMLElement;
    if (cible instanceof HTMLInputElement || cible instanceof HTMLTextAreaElement) return;
    if (document.querySelector('dialog[open]')) return;
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (e.key.toLowerCase() === 'm') ui.basculer();
    else if (e.key === 'Escape' && actif) ui.basculer(false);
  });
  return ui;
}
