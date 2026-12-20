import type * as THREE from 'three';
import type { Atelier } from '../atelier/atelier';
import type { Chantier } from '../batir/chantier';
import { estStructure } from '../monde/formes';

/**
 * L'interface du chantier (étape 6) :
 *  - le bouton « Efforts » montre ou cache pointes, fissures et déformée ;
 *  - dans la fiche d'une structure : son bilan (charges, appuis, barre la plus chargée), « Couper une barre », « Réparer ».
 * Couper se fait d'un clic ou d'un toucher sur la barre (au doigt comme à la souris).
 */

const CLE = 'axiome.efforts.v1';

export function brancherChantier(chantier: Chantier, atelier: Atelier, toile: HTMLCanvasElement, camera: THREE.Camera, stockage: Pick<Storage, 'getItem' | 'setItem'> | null): void {
  const bouton = document.getElementById('v-efforts') as HTMLButtonElement;
  try {
    chantier.efforts = stockage?.getItem(CLE) !== 'non';
  } catch {
    /* mémoire interdite */
  }
  const majBouton = () => bouton.setAttribute('aria-pressed', String(chantier.efforts));
  majBouton();
  bouton.addEventListener('click', () => {
    chantier.efforts = !chantier.efforts;
    majBouton();
    try {
      stockage?.setItem(CLE, chantier.efforts ? 'oui' : 'non');
    } catch {
      /* tant pis */
    }
  });

  const choisie = () => {
    const f = atelier.selectionnee;
    return f && estStructure(f.type) ? f : null;
  };
  const majCouper = () => {
    const b = document.getElementById('i-couper');
    if (b) {
      b.setAttribute('aria-pressed', String(chantier.couper));
      b.textContent = chantier.couper ? 'Touche une barre…' : 'Couper une barre';
    }
    document.body.classList.toggle('couper', chantier.couper);
  };
  document.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest('button');
    const f = choisie();
    if (!b || !f) return;
    if (b.id === 'i-couper') {
      chantier.couper = !chantier.couper;
      majCouper();
    } else if (b.id === 'i-reparer') {
      chantier.reparer(f.id);
      chantier.couper = false;
      majCouper();
    }
  });
  atelier.surChangement(() => {
    if (!choisie() && chantier.couper) {
      chantier.couper = false;
      majCouper();
    }
  });

  // Couper : on écoute avant l'Atelier, pour qu'un toucher sur une barre ne lâche pas la structure choisie.
  let depart: { x: number; y: number } | null = null;
  toile.addEventListener('pointerdown', (e) => (depart = { x: e.clientX, y: e.clientY }), true);
  toile.addEventListener(
    'pointerup',
    (e) => {
      const f = choisie();
      if (!chantier.couper || !f || !depart) return;
      const bouge = Math.hypot(e.clientX - depart.x, e.clientY - depart.y);
      depart = null;
      if (bouge > 6) return;
      const r = toile.getBoundingClientRect();
      const i = chantier.barreSous(f.id, e.clientX - r.left, e.clientY - r.top, camera, r.width, r.height);
      if (i === null) return;
      chantier.retirer(f.id, i);
      e.stopImmediatePropagation();
    },
    true,
  );

  // Le bilan de la structure choisie, quelques fois par seconde.
  const boucle = (t: number) => {
    const f = choisie();
    const el = document.getElementById('i-structure');
    if (f && el) {
      const texte = chantier.texte(f.id, t);
      if (texte !== null && el.innerHTML !== texte) el.innerHTML = texte;
    }
    requestAnimationFrame(boucle);
  };
  requestAnimationFrame(boucle);
}
