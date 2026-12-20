import { PALETTES, STYLE_DEFAUT, type Palette, type Style } from '../rendu/style';

/**
 * Panneau « Style » : relie les réglages du HTML au style courant.
 * Le texte fixe vit dans index.html ; ici on ne fait que lire et écrire les valeurs.
 */

type Curseur = 'epaisseur' | 'cachees' | 'voile' | 'lueur' | 'grille';

const FORMATS: Record<Curseur, (v: number) => string> = {
  epaisseur: (v) => `${v.toLocaleString('fr-FR', { maximumFractionDigits: 1 })} px`,
  cachees: (v) => `${Math.round(v * 100)} %`,
  voile: (v) => `${Math.round(v * 100)} %`,
  lueur: (v) => v.toLocaleString('fr-FR', { maximumFractionDigits: 1 }),
  grille: (v) => `${Math.round(v * 100)} %`,
};

export function brancherPanneau(initial: Style, surChangement: (s: Style) => void): void {
  let style = { ...initial };
  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

  const boutons = [...document.querySelectorAll<HTMLButtonElement>('[data-palette]')];
  const curseurs = Object.keys(FORMATS) as Curseur[];

  const afficher = () => {
    for (const b of boutons) b.setAttribute('aria-pressed', String(b.dataset.palette === style.palette));
    for (const c of curseurs) {
      $<HTMLInputElement>(`r-${c}`).value = String(style[c]);
      $(`v-${c}`).textContent = FORMATS[c](style[c]);
    }
  };

  const changer = (s: Style) => {
    style = s;
    afficher();
    surChangement(style);
  };

  for (const b of boutons) {
    b.addEventListener('click', () => {
      const p = b.dataset.palette as Palette;
      if (p in PALETTES) changer({ ...style, palette: p });
    });
  }
  for (const c of curseurs) {
    $<HTMLInputElement>(`r-${c}`).addEventListener('input', (e) => {
      changer({ ...style, [c]: Number((e.target as HTMLInputElement).value) });
    });
  }
  $('reinit').addEventListener('click', () => changer({ ...STYLE_DEFAUT }));

  const panneau = $('panneau');
  $('replier').addEventListener('click', () => {
    const ouvert = panneau.dataset.ouvert !== 'non';
    panneau.dataset.ouvert = ouvert ? 'non' : 'oui';
    $('replier').setAttribute('aria-expanded', String(!ouvert));
  });

  afficher();
}
