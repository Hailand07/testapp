import type { Constante } from '../noyau/registre';
import { ESPECES, type Sorte } from './petits';
import { nomDe } from './vue';
import { direTrajet, lireLieu, trajet, type Lecture, type Trajet } from './pourquoi';
import type { Lieu, Univers } from './univers';

/**
 * L'œil des lois : en appuyant longtemps sur une chose, on voit les lois qui la font, et leurs effets sur la Terre.
 * Un nombre souligné se change sur place : on le glisse à gauche ou à droite (ou flèches du clavier) ; deux touchers le remettent au réel.
 * Sur la Terre, il dit d'abord ce qu'est le lieu touché, puis remonte ses causes, chacune avec sa loi (pourquoi.ts).
 * Une conséquence ne se change jamais : la toucher dit d'où elle vient.
 */
export interface Commandes {
  avantChangement(): void;
  apresChangement(cle: string): void;
  revenir(): void;
  /** Rendre au sol son relief d'aujourd'hui. */
  rajeunir(): void;
  /** Faire venir le Marcheur là où on regarde. */
  venir(qui: 'marcheur' | 'gazelle' | 'lion' | Sorte): void;
  /** Pourquoi cet être va ainsi. */
  lire(sujet: string): Lecture | null;
  /** Montrer le lieu et le chemin de son eau ; rien quand l'œil se ferme. */
  montrer(lieu: Lieu | null, t: Trajet | null): void;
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
  if (sujet === 'sol') return { lois: ['frottement', 'pas', 'saut', 'pesanteur', 'photosynthese', 'arbre', 'repousse', 'vagues', 'courants', 'nuages', 'tempetes', 'ecoulement', 'crues', 'erosion', 'depot', 'flottaison', 'pluie', 'vents', 'altitude', 'mer', 'rotation', 'chaleur'], masse: null };
  if (sujet === 'gazelle') return { lois: ['vue', 'ouie', 'odorat', 'peur', 'contagion', 'groupe', 'chasse', 'blessure', 'sang', 'etouffer', 'naissance', 'voyage', 'heredite', 'vieillesse', 'frottement', 'pas', 'saut', 'pesanteur', 'repousse', 'arbre', 'pluie', 'chaleur'], masse: null };
  if (sujet === 'lion') return { lois: ['chasse', 'viande', 'etouffer', 'blessure', 'sang', 'vue', 'ouie', 'odorat', 'groupe', 'voyage', 'effort', 'metabolisme', 'coeur', 'vieillesse', 'frottement', 'pas', 'saut', 'pesanteur'], masse: null };
  if (sujet === 'criquet') return { lois: ['digestion', 'vol', 'sangFroid', 'ponte', 'nuee', 'repousse', 'peur', 'saut', 'frottement', 'pesanteur'], masse: null };
  if (sujet === 'abeille') return { lois: ['nectar', 'vol', 'danse', 'pollen', 'sangFroid', 'arbre', 'peur', 'pesanteur'], masse: null };
  if (sujet === 'poisson') return { lois: ['oxygeneEau', 'nage', 'algues', 'sangFroid', 'groupe', 'peur', 'ecoulement', 'photosynthese', 'pesanteur'], masse: null };
  if (sujet === 'soleil') return { lois: ['rayonnement', 'eclairement', 'gravitation'], masse: 'm_soleil' };
  if (sujet === 'terre') return { lois: ['mer', 'pluie', 'nuages', 'vents', 'tempetes', 'courants', 'boucle', 'vagues', 'photosynthese', 'arbre', 'repousse', 'ecoulement', 'crues', 'erosion', 'depot', 'flottaison', 'altitude', 'gravitation', 'rotation', 'chaleur', 'pesanteur'], masse: null };
  return { lois: ['gravitation'], masse: `m_${sujet}` };
}

export class Oeil {
  sujet: string | null = null;
  private pourquoi: string | null = null;
  private readonly nombres = new Map<string, HTMLElement[]>();
  private readonly lignes = new Map<string, { valeur: HTMLElement; reel: HTMLElement; li: HTMLElement }>();
  private dernier = 0;
  /** Le lieu interrogé : il reste celui-là même si le regard s'en va. */
  lieu: Lieu | null = null;
  private lecture: Lecture | null = null;
  private dit: { nom: HTMLElement; reel: HTMLElement; goutte: HTMLElement; causes: Map<string, HTMLElement> } | null = null;
  private trajet: Trajet | null = null;
  private monde: unknown[] = [];
  private relu = 0;
  /** Un nombre est sous le doigt : on ne refait pas la page. */
  private tenu = false;

  constructor(
    private readonly gauche: HTMLElement,
    private readonly droite: HTMLElement,
    private readonly u: Univers,
    private readonly cmd: Commandes,
  ) {
    u.registre.quandChange(() => this.ecrireNombres());
  }

  ouvrir(sujet: string, lieu: Lieu | null = null): void {
    this.sujet = sujet;
    this.lieu = lieu && { ...lieu };
    this.lecture = lieu ? lireLieu(this.u, lieu) : this.cmd.lire(sujet);
    this.monde = [];
    this.relu = 0;
    this.pourquoi = null;
    this.construire();
    document.body.classList.add('oeil');
  }

  fermer(): void {
    this.sujet = null;
    this.lieu = null;
    this.cmd.montrer(null, null);
    document.body.classList.remove('oeil');
  }

  private construire(): void {
    if (!this.sujet) return;
    const { lois, masse } = loisDe(this.sujet);
    this.nombres.clear();
    this.lignes.clear();
    const titre = document.createElement('h2');
    const lu = this.lecture;
    titre.textContent = lu ? lu.nom : this.sujet === 'sol' ? 'Ici, sur la Terre' : nomDe(this.sujet);
    const revenir = document.createElement('button');
    revenir.id = 'revenir';
    revenir.textContent = 'Revenir au monde réel';
    revenir.onclick = () => this.cmd.revenir();
    const blocs: HTMLElement[] = [titre];
    if (masse) blocs.push(this.equation(`sa masse = {${masse}}`, ''));
    this.dit = null;
    if (lu) {
      const [reel, goutte] = [document.createElement('p'), document.createElement('p')];
      reel.className = 'reel';
      goutte.className = 'goutte';
      const causes = new Map<string, HTMLElement>();
      // Le chemin dessiné dans le monde s'explique tout de suite.
      blocs.push(reel, goutte);
      for (const c of lu.causes) {
        // Deux raisons pour une même loi se suivent sous la même équation.
        const deja = causes.get(c.loi);
        const p = deja ?? document.createElement('p');
        p.className = 'cause';
        p.textContent = deja ? `${p.textContent} ${c.texte}` : c.texte;
        if (deja) continue;
        causes.set(c.loi, p);
        const l = this.u.registre.lois.get(c.loi)!;
        const e = this.equation(l.equation, l.nom);
        e.prepend(p);
        blocs.push(e);
      }
      const suite = document.createElement('h2');
      suite.className = 'suite';
      suite.textContent = this.sujet === 'gazelle' ? 'Les autres lois qu’elle suit' : this.sujet in ESPECES || this.sujet === 'lion' ? 'Les autres lois de sa vie' : this.sujet === 'sol' ? 'Les autres lois d’ici' : 'Les autres lois de la Terre';
      blocs.push(suite);
      this.dit = { nom: titre, reel, goutte, causes };
    }
    for (const id of lois) {
      if (this.dit?.causes.has(id)) continue;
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
      const venir = ([['marcheur', 'Faire venir le Marcheur ici'], ['gazelle', 'Faire venir le troupeau ici'], ['lion', 'Faire venir les lions ici'], ['criquet', 'Faire venir les criquets ici'], ['abeille', 'Faire venir les abeilles ici'], ['poisson', 'Faire venir les poissons ici']] as const).map(([qui, texte]) => {
        const b = document.createElement('button');
        b.className = 'venir';
        b.dataset.qui = qui;
        b.textContent = texte;
        b.onclick = () => this.cmd.venir(qui);
        return b;
      });
      const fin = blocs.findIndex((b) => b.className === 'suite');
      blocs.splice(fin < 0 ? 1 : fin, 0, ...venir);
    }
    this.gauche.replaceChildren(...blocs, revenir);
    this.gauche.scrollTop = 0;

    const t2 = document.createElement('h2');
    t2.textContent = 'Sur la Terre, maintenant';
    const ul = document.createElement('ul');
    // Au sol, ce qui se passe ici d'abord ; ailleurs, l'ordre de la chaîne.
    const toutes = [...this.u.registre.consequences.values()];
    if (this.sujet === 'sol' || this.lieu) toutes.sort((a, b) => b.etage - a.etage);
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
      this.tenu = true;
      prise = { x: e.clientX, v: this.u.registre.valeur(cle) };
    });
    s.addEventListener('pointermove', (e) => {
      if (prise && Math.abs(e.clientX - prise.x) > 3) {
        touche = 0;
        mettre(pousser(prise.v, e.clientX - prise.x));
      }
    });
    const fin = () => {
      this.tenu = false;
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

  /** Relit le lieu : une loi a pu en faire autre chose. */
  private relire(t: number, jumeau: Univers | null): void {
    if (!this.lecture || (this.relu && t - this.relu < 0.5)) return;
    this.relu = t || 1e-3;
    const u = this.u;
    const l = this.lieu;
    const monde = [u.flots, u.mer, u.relief?.version, u.relief?.usure];
    if (l && (monde.some((x, i) => x !== this.monde[i]) || !this.monde.length)) {
      this.monde = monde;
      this.trajet = trajet(u, l);
      this.cmd.montrer(l, this.trajet);
    }
    const lu = l ? lireLieu(u, l) : this.cmd.lire(this.sujet!);
    if (!lu) return;
    const cles = (x: Lecture | null) => [...new Set(x?.causes.map((c) => c.loi))].sort().join();
    const autres = cles(lu) !== cles(this.lecture);
    this.lecture = lu;
    if (autres && !this.tenu) {
      // D'autres causes : on refait la page, sans perdre le nombre qu'on tenait ni l'endroit où on lisait.
      const cle = (document.activeElement as HTMLElement | null)?.dataset?.cle;
      const [a, b, p] = [this.gauche.scrollTop, this.droite.scrollTop, this.pourquoi];
      this.construire();
      this.pourquoi = p;
      this.expliquer();
      if (cle) this.nombres.get(cle)?.[0].focus({ preventScroll: true });
      [this.gauche.scrollTop, this.droite.scrollTop] = [a, b];
    }
    const d = this.dit;
    if (!d) return;
    const mettre = (e: HTMLElement, x: string) => { if (e.textContent !== x) e.textContent = x; };
    mettre(d.nom, lu.nom);
    const vrai = jumeau && l && lireLieu(jumeau, l);
    mettre(d.reel, vrai && vrai.nom !== lu.nom ? `Dans le monde réel : ${vrai.nom.toLowerCase()}.` : '');
    for (const [loi, e] of d.causes) mettre(e, lu.causes.filter((c) => c.loi === loi).map((c) => c.texte).join(' '));
    mettre(d.goutte, l ? direTrajet(this.trajet) : '');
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
  suivre(t: number, regard: Lieu, jumeau: Univers | null): void {
    if (!this.sujet || t - this.dernier < 0.12) return;
    this.dernier = t;
    this.relire(t, jumeau);
    const lieu = this.lieu ?? regard;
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
