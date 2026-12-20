import { G, MU, PENTE_LIMITE, accelerationGlissement, vitesseChute, vitesseSaut } from '../marcheur/lois';
import { HAUTEUR_SAUT } from '../marcheur/controleur';
import type { Marcheur } from '../marcheur/marcheur';

/**
 * Le bouton « Marcher », la touche M, et le bandeau qui montre la loi en action :
 * pente tenue ou trop raide, glissade, saut, chute.
 */

const nombre = (x: number, d = 1) => x.toFixed(d).replace('.', ',');
const deg = (x: number) => `${Math.round(x)}°`;

export interface JeuUI {
  readonly actif: boolean;
  basculer(actif?: boolean): void;
  afficher(): void;
}

/** Ce que dit le bandeau pour l'état du moment : un titre et la loi. */
export function texteLoi(m: Marcheur['corps'], depuisAtterrissage: number): [string, string] {
  const lim = deg(PENTE_LIMITE);
  const mu = nombre(MU);
  switch (m.etat) {
    case 'bloque': {
      const t = Math.tan((m.penteDevant * Math.PI) / 180);
      return [`Trop raide : ${deg(m.penteDevant)}`, `tan ${deg(m.penteDevant)} = ${nombre(t, 2)} > μ = ${mu} · au-delà de ${lim}, le frottement ne le retient plus : il ne peut pas monter.`];
    }
    case 'glisse': {
      const a = accelerationGlissement(m.pente);
      return [`Il glisse sur ${deg(m.pente)}`, `a = g (sin θ − μ cos θ) = ${nombre(a)} m/s² · v = ${nombre(m.vitesseGlisse)} m/s`];
    }
    case 'air':
      if (m.vitesse.y > 0) return ['Saut', `v₀ = √(2 g h) = ${nombre(vitesseSaut(HAUTEUR_SAUT))} m/s pour monter de h = ${nombre(HAUTEUR_SAUT)} m`];
      return ['Chute libre', `a = g = ${nombre(G, 2)} m/s² · v = ${nombre(-m.vitesse.y)} m/s`];
    default: {
      if (depuisAtterrissage < 2.2 && m.derniereChute > 0.6) {
        return [`Chute de ${nombre(m.derniereChute)} m`, `il touche le sol à v = √(2 g h) = ${nombre(vitesseChute(m.derniereChute))} m/s`];
      }
      const allure = m.etat === 'course' ? 'Il court' : m.etat === 'marche' ? 'Il marche' : 'Debout';
      if (m.pente < 1) return [`${allure} · sol plat`, `Pente 0° : rien ne le pousse. Il glisserait au-delà de ${lim} (tan θ > μ = ${mu}).`];
      return [`${allure} · pente ${deg(m.pente)}`, `tan ${deg(m.pente)} = ${nombre(Math.tan((m.pente * Math.PI) / 180), 2)} ≤ μ = ${mu} : le frottement le retient.`];
    }
  }
}

export function brancherMarcheurUI(marcheur: Marcheur, changer: (actif: boolean) => void): JeuUI {
  const $ = (id: string) => document.getElementById(id) as HTMLElement;
  const bouton = $('marcher');
  const bandeau = $('loi');
  const titre = $('loi-titre');
  const texte = $('loi-texte');
  let actif = false;
  let dernier = '';
  let auSol = marcheur.corps.auSol;
  let atterri = 1e9;
  let avant = performance.now();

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
    afficher() {
      const maintenant = performance.now();
      atterri += (maintenant - avant) / 1000;
      avant = maintenant;
      const c = marcheur.corps;
      if (c.auSol && !auSol) atterri = 0;
      auSol = c.auSol;
      if (!actif) return;
      const [t, l] = texteLoi(c, atterri);
      const cle = t + l;
      if (cle === dernier) return;
      dernier = cle;
      titre.textContent = t;
      texte.textContent = l;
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
