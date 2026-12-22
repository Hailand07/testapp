import type { Constante } from '../noyau/registre';
import { nomDe } from './vue';
import type { Lieu, Univers } from './univers';

/**
 * L'œil des lois : en appuyant longtemps sur une chose, on voit les lois qui la font, et leurs effets sur la Terre.
 * Un nombre souligné se change sur place : on le glisse à gauche ou à droite (ou flèches du clavier) ; deux touchers le remettent au réel.
 * Une conséquence ne se change jamais : la toucher dit d'où elle vient.
 */
export interface Commandes {
  avantChangement(): void;
  apresChangement(cle: string): void;
  revenir(): void;
  /** Rendre au sol son relief d'aujourd'hui. */
  rajeunir(): void;
  /** Faire venir le Marcheur là où on regarde. */
  venir(): void;
}

const EXP = '⁰¹²³⁴⁵⁶⁷⁸⁹';
export function nombre(x: number): string {
  if (x === 0) return '0';
  const e = Math.floor(Math.log10(Math.abs(x)));
  if (e >= 5 || e <= -3) return `${(x / 10 ** e).toFixed(2).replace('.', ',')} × 10${[...String(e)].map((c) => (c === '-' ? '⁻' : EXP[+c])).join('')}`;
  return x.toLocaleString('fr-FR', { maximumFractionDigits: Math.max(0, 2 - Math.max(0, e)) });
}

/** « × 2 », « ÷ 3 » : l'écart avec le monde réel. */
export function ecart(c: Constante, v: number): string {
  if (v === c.reelle || c.reglage === 'ajout') return '';
  const r = v / c.reelle;
  return r > 1 ? ` (× ${nombre(+r.toPrecision(3))})` : ` (÷ ${nombre(+(1 / r).toPrecision(3))})`;
}

/** Les lois à montrer selon ce qu'on regarde. */
export function loisDe(sujet: string): { lois: string[]; masse: string | null } {
  if (sujet === 'sol') return { lois: ['frottement', 'pas', 'saut', 'pesanteur', 'photosynthese', 'arbre', 'vagues', 'courants', 'nuages', 'tempetes', 'ecoulement', 'crues', 'erosion', 'depot', 'flottaison', 'pluie', 'vents', 'altitude', 'mer', 'rotation', 'chaleur'], masse: null };
  if (sujet === 'soleil') return { lois: ['rayonnement', 'eclairement', 'gravitation'], masse: 'm_soleil' };
  if (sujet === 'terre') return { lois: ['mer', 'pluie', 'nuages', 'vents', 'tempetes', 'courants', 'boucle', 'vagues', 'photosynthese', 'arbre', 'ecoulement', 'crues', 'erosion', 'depot', 'flottaison', 'altitude', 'gravitation', 'rotation', 'chaleur', 'pesanteur'], masse: null };
  return { lois: ['gravitation'], masse: `m_${sujet}` };
}

export class Oeil {
  sujet: string | null = null;
  private pourquoi: string | null = null;
  private readonly nombres = new Map<string, HTMLElement[]>();
  private readonly lignes = new Map<string, { valeur: HTMLElement; reel: HTMLElement; li: HTMLElement }>();
  private dernier = 0;

  constructor(
    private readonly gauche: HTMLElement,
    private readonly droite: HTMLElement,
    private readonly u: Univers,
    private readonly cmd: Commandes,
  ) {
    u.registre.quandChange(() => this.ecrireNombres());
  }

  ouvrir(sujet: string): void {
    this.sujet = sujet;
    this.pourquoi = null;
    this.construire();
    document.body.classList.add('oeil');
  }

  fermer(): void {
    this.sujet = null;
    document.body.classList.remove('oeil');
  }

  private construire(): void {
    if (!this.sujet) return;
    const { lois, masse } = loisDe(this.sujet);
    this.nombres.clear();
    this.lignes.clear();
    const titre = document.createElement('h2');
    titre.textContent = this.sujet === 'sol' ? 'Ici, sur la Terre' : nomDe(this.sujet);
    const revenir = document.createElement('button');
    revenir.id = 'revenir';
    revenir.textContent = 'Revenir au monde réel';
    revenir.onclick = () => this.cmd.revenir();
    const blocs: HTMLElement[] = [titre];
    if (masse) blocs.push(this.equation(`sa masse = {${masse}}`, ''));
    for (const id of lois) {
      const l = this.u.registre.lois.get(id)!;
      blocs.push(this.equation(l.equation, l.nom, l.note));
    }
    if (this.sujet === 'sol' || this.sujet === 'terre') {
      const jeune = document.createElement('button');
      jeune.id = 'rajeunir';
      jeune.textContent = 'Retrouver le relief d’aujourd’hui';
      jeune.onclick = () => this.cmd.rajeunir();
      blocs.splice(1, 0, jeune);
    }
    if (this.sujet === 'sol') {
      const venir = document.createElement('button');
      venir.className = 'venir';
      venir.textContent = 'Faire venir le Marcheur ici';
      venir.onclick = () => this.cmd.venir();
      blocs.splice(1, 0, venir);
    }
    this.gauche.replaceChildren(...blocs, revenir);
    this.gauche.scrollTop = 0;

    const t2 = document.createElement('h2');
    t2.textContent = 'Sur la Terre, maintenant';
    const ul = document.createElement('ul');
    // Au sol, ce qui se passe ici d'abord ; ailleurs, l'ordre de la chaîne.
    const toutes = [...this.u.registre.consequences.values()];
    if (this.sujet === 'sol') toutes.sort((a, b) => b.etage - a.etage);
    for (const c of toutes) {
      const li = document.createElement('li');
      const b = document.createElement('button');
      const [nom, valeur, reel] = ['span', 'b', 'small'].map((x) => document.createElement(x));
      nom.textContent = c.nom;
      b.append(nom, valeur, reel);
      b.setAttribute('aria-expanded', 'false');
      b.onclick = () => {
        this.pourquoi = this.pourquoi === c.id ? null : c.id;
        this.expliquer();
      };
      li.append(b);
      li.dataset.id = c.id;
      ul.append(li);
      this.lignes.set(c.id, { valeur, reel, li });
    }
    this.droite.replaceChildren(t2, ul);
    this.droite.scrollTop = 0;
    this.ecrireNombres();
  }

  private expliquer(): void {
    for (const [id, l] of this.lignes) {
      l.li.querySelector('p')?.remove();
      l.li.firstElementChild!.setAttribute('aria-expanded', String(id === this.pourquoi));
      if (id !== this.pourquoi) continue;
      const r = this.u.registre;
      const c = r.consequences.get(id)!;
      const noms = c.causes.map((x) => r.consequences.get(x)?.nom.toLowerCase() ?? r.constantes.get(x)!.nom);
      const p = document.createElement('p');
      // Les onze masses des astres se résument.
      const courts = noms.length > 6 ? ['la constante de gravitation', 'la masse de tous les astres'] : noms;
      p.textContent = `${r.lois.get(c.loi)!.nom}. Dépend de : ${courts.join(', ')}.`;
      l.li.append(p);
    }
  }

  private equation(modele: string, nom: string, note = ''): HTMLElement {
    const d = document.createElement('div');
    d.className = 'loi';
    if (nom) {
      const h = document.createElement('h3');
      h.textContent = nom;
      d.append(h);
    }
    const p = document.createElement('p');
    p.className = 'eq';
    for (const m of modele.split(/(\{\w+\})/)) {
      const cle = /^\{(\w+)\}$/.exec(m)?.[1];
      p.append(cle ? this.nombreVivant(cle) : m);
    }
    d.append(p);
    if (note) {
      const n = document.createElement('small');
      n.textContent = note;
      d.append(n);
    }
    return d;
  }

  private nombreVivant(cle: string): HTMLElement {
    const c = this.u.registre.constantes.get(cle)!;
    const s = document.createElement('span');
    s.className = 'nombre';
    s.dataset.cle = cle;
    s.tabIndex = 0;
    s.setAttribute('role', 'slider');
    s.setAttribute('aria-label', c.nom);
    s.setAttribute('aria-valuemin', String(c.min));
    s.setAttribute('aria-valuemax', String(c.max));
    const mettre = (v: number) => {
      this.cmd.avantChangement();
      this.u.registre.changer(cle, v);
    };
    const pousser = (v0: number, n: number) => (c.reglage === 'rapport' ? v0 * Math.exp(n * 0.0069) : v0 + (n * (c.max - c.min)) / 500);
    let prise: { x: number; v: number } | null = null;
    let touche = 0;
    s.addEventListener('pointerdown', (e) => {
      s.setPointerCapture(e.pointerId);
      prise = { x: e.clientX, v: this.u.registre.valeur(cle) };
    });
    s.addEventListener('pointermove', (e) => {
      if (prise && Math.abs(e.clientX - prise.x) > 3) {
        touche = 0;
        mettre(pousser(prise.v, e.clientX - prise.x));
      }
    });
    const fin = () => {
      if (!prise) return;
      prise = null;
      this.cmd.apresChangement(cle);
    };
    s.addEventListener('pointerup', (e) => {
      const immobile = prise && Math.abs(e.clientX - prise.x) <= 3;
      if (immobile && e.timeStamp - touche < 400) mettre(c.reelle);
      touche = immobile ? e.timeStamp : 0;
      fin();
    });
    s.addEventListener('pointercancel', fin);
    s.addEventListener('keydown', (e) => {
      const n = { ArrowRight: 10, ArrowUp: 10, ArrowLeft: -10, ArrowDown: -10, PageUp: 100, PageDown: -100 }[e.key];
      if (n === undefined && e.key !== 'Home') return;
      e.preventDefault();
      mettre(n === undefined ? c.reelle : pousser(this.u.registre.valeur(cle), n));
      this.cmd.apresChangement(cle);
    });
    this.nombres.set(cle, [...(this.nombres.get(cle) ?? []), s]);
    return s;
  }

  private ecrireNombres(): void {
    for (const [cle, liste] of this.nombres) {
      const c = this.u.registre.constantes.get(cle)!;
      const v = this.u.registre.valeur(cle);
      const texte = `${nombre(v)}${c.unite === '°' ? '' : '\u00a0'}${c.unite}${ecart(c, v)}`.trim();
      for (const s of liste) {
        s.textContent = texte;
        s.setAttribute('aria-valuenow', String(v));
        s.setAttribute('aria-valuetext', texte);
      }
    }
  }

  /** Les conséquences, relues quelques fois par seconde. */
  suivre(t: number, lieu: Lieu, jumeau: Univers | null): void {
    if (!this.sujet || t - this.dernier < 0.12) return;
    this.dernier = t;
    document.body.classList.toggle('change', jumeau !== null);
    document.body.classList.toggle('vieux', this.u.age > 0);
    for (const c of this.u.consequences(lieu, jumeau)) {
      const l = this.lignes.get(c.id);
      if (!l) continue;
      if (l.valeur.textContent !== c.texte) l.valeur.textContent = c.texte;
      const r = c.reel ? `réel : ${c.reel}` : '';
      if (l.reel.textContent !== r) l.reel.textContent = r;
    }
  }
}
