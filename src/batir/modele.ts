import type { Forme } from '../monde/formes';
import { genererCharpente, genererPont, genererTour, type Treillis } from './treillis';

/** Le treillis d'une forme de structure, dans son repère (base à y = 0, centré en x et z) ; null pour les autres formes. */
export function treillisDe(f: Forme): Treillis | null {
  const v = f.dims;
  switch (f.type) {
    case 'pont':
      return genererPont({ portee: v.portee, hauteur: v.hauteur, largeur: v.largeur, travees: v.travees });
    case 'tour':
      return genererTour({ hauteur: v.hauteur, base: v.base, etages: v.etages });
    case 'charpente':
      return genererCharpente({ portee: v.portee, pente: v.pente, longueur: v.longueur, fermes: v.fermes, travees: v.travees });
    default:
      return null;
  }
}
