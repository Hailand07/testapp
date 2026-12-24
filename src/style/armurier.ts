import { aire, besoin, BORNES, juger, jugerArc, MODELES, nommer, normaliser, simple, type Arme, type Bilan, type BilanArc, type Dessin, type P2 } from '../marcheur/arme';
import { METAUX } from '../marcheur/metal';
import type { Metal } from '../marcheur/objets';
import { MATIERES, type Sorte } from '../marcheur/sac';
import { Arc, plierArme } from './armes';
import type { Picto } from './pictos';
import { croix, doux, moins, nuance, Pliage, unite, type P3 } from './pliage';
import { image } from './vignette';
import './table.css';

/**
 * La table de l'armurier : on dessine le contour, et tout le reste s'en déduit (VISION §7 ter, étape 6).
 * Elle pèse, équilibre, dit ce qui céderait ; elle prévient, elle n'empêche pas.
 */
type Outil = 'points' | 'fil' | 'gomme';
const NOMS: Record<Outil, string> = { points: 'Déplacer les points', fil: 'Aiguiser un côté', gomme: 'Effacer un point' };
const AIDES: Record<Outil, string> = { points: 'Tire un point. Touche un côté pour en ajouter un.', fil: 'Touche un côté : il devient tranchant. Le coup part vers le bas.', gomme: 'Touche un point pour l’ôter.' };
const PAS = 0.005, CLE = 'axiome.arme', CLAIR = '#f6f1e6', TEINTES: Record<Metal, string> = { cuivre: '#c4703f', bronze: '#b08a3e', fer: '#7d858e', acier: '#9aa6b2' }, PAILLE = [0xd9bd76, 0xcbad63, 0xe3c988];
const nb = (v: number, d = 0): string => v.toLocaleString('fr-FR', { minimumFractionDigits: d, maximumFractionDigits: d }), sur = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;'), maj = (s: string) => s[0].toUpperCase() + s.slice(1);
const mm = (v: number) => `${nb(v * 1000, v < 0.01 ? 1 : 0)} mm`, borne = (v: number, [a, b]: readonly [number, number]) => Math.min(b, Math.max(a, v)), copie = (d: Dessin): Dessin => structuredClone(d);

export class Armurier {
  private d: Dessin; private avant: Dessin[] = []; private outil: Outil = 'points'; private vue: 'plan' | 'volume' = 'plan'; private miroir = false; private volet: 'modeles' | 'reglages' | null = null; private phrase = '';
  private bilan!: Bilan | BilanArc; private sale = true; private entier = false;
  private cu = 0; private cv = 0; private k = 500; private vise: { u: number; v: number; k: number } | null = null; private a = 0.5; private i = 0.35;
  private tenu: { id: number; i: number; j: number; de: Dessin; X: number; Y: number; bouge: boolean } | null = null; private doigts = new Map<number, { x: number; y: number }>(); private glisse = false; private tourne: number | null = null;
  private essai: { t: number; dit: boolean } | null = null; private plis: Pliage | null = null; private arc: Arc | null = null;
  private toile: HTMLCanvasElement; private x: CanvasRenderingContext2D; private L = 0; private H = 0; private zone = { x: 0, y: 0, l: 1, h: 1 };
  /** Ce qu'il a sur lui ; `null` : le Marcheur a tout. */
  porte: ((s: Sorte) => number) | null = null;

  constructor(private ou: HTMLElement, picto: (n: Picto) => string, private o: { forger(d: Dessin): void; fermer(): void }) {
    let d: Dessin | null = null; try { d = normaliser(JSON.parse(localStorage.getItem(CLE) ?? 'null')); } catch { /* rien de gardé */ }
    this.d = d ?? MODELES[0](); this.miroir = this.symetrique(); this.juger();
    const b = (attr: string, p: Picto, nom: string) => `<button type="button" ${attr} aria-label="${nom}" title="${nom}">${picto(p)}</button>`;
    const regle = (cle: string, nom: string, pour: 'fer' | 'arc') => `<div class="regle" data-pour="${pour}"><span>${nom}</span>${b(`data-regle="${cle}" data-pas="-1"`, 'moins', `${nom} : moins`)}<output data-dit="${cle}"></output>${b(`data-regle="${cle}" data-pas="1"`, 'plus', `${nom} : plus`)}</div>`;
    ou.innerHTML = `<canvas></canvas>
      <div class="outils" role="group" aria-label="Que dessiner" data-pour="fer">${(Object.keys(NOMS) as Outil[]).map((q) => b(`data-outil="${q}"`, q, NOMS[q])).join('')}</div>
      <div class="vues" role="group" aria-label="D’où l’on regarde">${b('data-vue="plan"', 'plan', 'À plat')}${b('data-vue="volume"', 'volume', 'En 3D')}<i></i><span class="large" data-pour="fer">${b('data-miroir', 'miroir', 'Les deux côtés pareils')}</span>${b('data-volet="reglages"', 'reglages', 'Matière et mesures')}${b('data-annuler', 'annuler', 'Annuler')}${b('data-cadrer', 'cadrer', 'Tout voir, ou de près')}${b('data-volet="modeles"', 'modeles', 'Partir d’un exemple')}</div>
      <div class="exemples" data-pan="modeles" hidden></div>
      <div class="exemples reglages" data-pan="reglages" hidden><div class="matieres" role="group" aria-label="Métal" data-pour="fer">${(Object.keys(TEINTES) as Metal[]).map((m) => `<button type="button" data-metal="${m}"><i style="background:${TEINTES[m]}"></i><span>${maj(m)}</span></button>`).join('')}</div>${regle('e', 'Épaisseur du fer', 'fer')}${regle('manche', 'Longueur du manche', 'fer')}${regle('r', 'Grosseur du manche', 'fer')}${regle('long', 'Longueur', 'arc')}${regle('large', 'Largeur des branches', 'arc')}${regle('ep', 'Épaisseur des branches', 'arc')}<div class="oui" data-pour="fer"><button type="button" data-trempe>Tremper dans l’eau</button></div></div>
      <div class="fiche"><div class="dit"></div><div class="faire"><button type="button" data-essayer>${picto('frappe')}<span>Essayer</span></button><button type="button" data-forger data-fait>${picto('forge')}<span>Forger</span></button></div></div>
      <button type="button" class="rond clore" data-clore aria-label="Fermer la table" title="Fermer la table">${picto('fermer')}</button>`;
    this.toile = ou.querySelector('canvas')!; this.x = this.toile.getContext('2d')!;
    ou.addEventListener('click', (e) => { const q = (e.target as HTMLElement).closest<HTMLElement>('button'); if (q) this.toucher(q.dataset); });
    this.ecouter(); this.ecrire();
  }
  get ouverte(): boolean { return !this.ou.hidden; }
  get dessin(): Dessin { return this.d; }
  ouvrir(): void { this.ou.hidden = false; this.essai = null; this.sale = true; this.phrase = ''; this.ecrire(); this.mesurer(); this.cadrer(true); }

  // --- Changer le dessin ---
  private get fer(): Arme | null { return this.d.sorte === 'fer' ? this.d : null; }
  private symetrique(): boolean { const f = this.fer; return !!f && f.forme.every((p) => this.jumeau(f.forme, p) >= 0); }
  private jumeau(F: readonly P2[], [x, y]: P2): number { return F.findIndex((q) => Math.abs(q[0] - x) < 0.003 && Math.abs(q[1] + y) < 0.003); }
  private juger(): void { this.bilan = this.d.sorte === 'arc' ? jugerArc(this.d) : juger(this.d); if (this.d.sorte === 'fer') this.d.nom = nommer(this.d, this.bilan as Bilan); this.plis = null; this.sale = true; }
  private changer(f: (d: Dessin) => boolean | void, non = ''): boolean {
    const d = copie(this.d), r = f(d) === false ? null : normaliser(d); if (!r) { this.phrase = non; this.ecrire(); return false; }
    this.retenir(this.d); this.d = r; this.phrase = ''; this.garder(); return true;
  }
  private retenir(d: Dessin): void { this.avant.push(d); if (this.avant.length > 60) this.avant.shift(); }
  private garder(): void { this.juger(); try { localStorage.setItem(CLE, JSON.stringify(this.d)); } catch { /* la place manque */ } this.ecrire(); }
  private toucher(q: DOMStringMap): void {
    if ('essayer' in q) { if (this.essai) this.finEssai(); else { this.volet = null; this.vue = 'volume'; this.a = -0.5; this.i = 0.28; this.essai = { t: 0, dit: false }; this.cadrer(); this.ecrire(); } return; }
    if (this.essai) this.finEssai();
    if ('forger' in q) return this.o.forger(copie(this.d)); if ('clore' in q) return this.o.fermer();
    if (q.outil) { this.outil = q.outil as Outil; this.phrase = AIDES[this.outil]; if (this.vue === 'volume') { this.vue = 'plan'; this.cadrer(); } }
    else if (q.vue) { this.vue = q.vue as 'plan'; this.a = 0.5; this.i = 0.35; this.cadrer(); }
    else if ('miroir' in q) { this.miroir = !this.miroir; this.phrase = this.miroir ? 'Ce que tu fais d’un côté se fait de l’autre.' : 'Chaque côté est libre.'; }
    else if ('annuler' in q) { const d = this.avant.pop(); if (d) { this.d = d; this.phrase = ''; this.garder(); } }
    else if ('cadrer' in q) { this.entier = !this.entier; this.cadrer(); }
    else if (q.modele) { this.retenir(this.d); this.d = MODELES[+q.modele](); this.miroir = this.symetrique(); this.phrase = ''; this.entier = false; this.garder(); this.cadrer(); }
    else if (q.metal) this.changer((d) => { if (d.sorte === 'fer') d.m = q.metal as Metal; });
    else if ('trempe' in q) { this.changer((d) => { if (d.sorte === 'fer') d.trempe = !d.trempe; }); if (this.fer?.trempe && this.fer.m !== 'acier') { this.phrase = 'Sans charbon dedans, tremper ne change rien. Il faut de l’acier.'; this.ecrire(); } }
    else if (q.regle) this.regler(q.regle, +q.pas!);
    if (q.volet) this.volet = this.volet === q.volet ? null : (q.volet as 'modeles'); else if (q.modele || q.outil || q.vue || 'cadrer' in q) this.volet = null;
    this.ecrire();
  }
  private regler(cle: string, s: number): void {
    const pas = (v: number, p: number, b: readonly [number, number]) => borne(Math.round((v + s * p) / p) * p, b);
    this.changer((d) => {
      if (d.sorte === 'arc') { if (cle === 'long') d.long = pas(d.long, 0.05, BORNES.long); else if (cle === 'large') d.large = pas(d.large, 0.002, BORNES.large); else d.e = pas(d.e, 0.0005, BORNES.ep); }
      else if (cle === 'e') d.e = pas(d.e, d.e + s * 1e-6 < 0.01 ? 0.0005 : 0.002, BORNES.e); else if (cle === 'manche') d.manche = pas(d.manche, d.manche + s * 1e-6 < 0.3 ? 0.02 : 0.05, BORNES.manche); else d.r = pas(d.r, 0.001, BORNES.r);
    });
    if (cle === 'long' || cle === 'manche') this.cadrer();
  }
  private pres(X: number, Y: number, R: number): number { const f = this.fer; let [r, w] = [-1, R]; f?.forme.forEach((p, i) => { const [a, b] = this.ecran(p), d = Math.hypot(a - X, b - Y); if (d < w) { w = d; r = i; } }); return r; }
  private cote(X: number, Y: number, R: number): { i: number; p: P2 } | null {
    const f = this.fer; let r: { i: number; p: P2 } | null = null, w = R; if (!f) return null;
    f.forme.forEach((p, i) => { const q = f.forme[(i + 1) % f.forme.length], [a, b] = [this.ecran(p), this.ecran(q)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, t = Math.min(1, Math.max(0, ((X - a[0]) * (b[0] - a[0]) + (Y - a[1]) * (b[1] - a[1])) / l ** 2)), d = Math.hypot(a[0] + (b[0] - a[0]) * t - X, a[1] + (b[1] - a[1]) * t - Y); if (d < w) { w = d; r = { i, p: [p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t] }; } });
    return r;
  }
  /** Le côté d'en face, dans le miroir. */
  private enFace(F: readonly P2[], i: number): number { const n = F.length, [a, b] = [this.jumeau(F, F[i]), this.jumeau(F, F[(i + 1) % n])]; return a >= 0 && b >= 0 && (b + 1) % n === a ? b : -1; }
  private toucherPoint(X: number, Y: number, R: number): void {
    const f = this.fer; if (!f) return; const i = this.pres(X, Y, R), c = this.cote(X, Y, R);
    if (this.outil === 'gomme') {
      if (i < 0) { this.phrase = AIDES.gomme; this.ecrire(); return; }
      this.changer((d) => { if (d.sorte !== 'fer') return false; const j = this.miroir ? this.jumeau(f.forme, f.forme[i]) : -1, l = [...new Set([i, ...(j >= 0 ? [j] : [])])].sort((a, b) => b - a); if (d.forme.length - l.length < 3) return false; for (const k of l) { d.forme.splice(k, 1); d.fil.splice(k, 1); } return true; }, 'Il faut au moins trois points, et des côtés qui ne se croisent pas.'); return;
    }
    if (this.outil === 'fil') { if (!c) { this.phrase = AIDES.fil; this.ecrire(); return; } const v = !f.fil[c.i], j = this.miroir ? this.enFace(f.forme, c.i) : -1; this.changer((d) => { if (d.sorte === 'fer') { d.fil[c.i] = v; if (j >= 0) d.fil[j] = v; } }); return; }
    if (i >= 0 || !c) { this.phrase = AIDES.points; this.ecrire(); return; }
    const net = ([x, y]: P2): P2 => [Math.round(x / PAS) * PAS, Math.round(y / PAS) * PAS], p = net(c.p), j = this.miroir ? this.enFace(f.forme, c.i) : -1;
    this.changer((d) => { if (d.sorte !== 'fer' || d.forme.length + (j >= 0 ? 2 : 1) > BORNES.points) return false; const l: [number, P2][] = [[c.i, p]]; if (j >= 0 && j !== c.i) l.push([j, [p[0], -p[1]]]); l.sort((a, b) => b[0] - a[0]); for (const [k, q] of l) { d.forme.splice(k + 1, 0, q); d.fil.splice(k + 1, 0, d.fil[k]); } return true; }, `Pas plus de ${BORNES.points} points.`);
  }
  /** Le doigt mène un point ; le contour ne se croise jamais. */
  private mener(X: number, Y: number): void {
    const t = this.tenu!, d = this.d; if (d.sorte !== 'fer') return; const [x, y] = this.lieu(X, Y);
    if (t.i === -2) { d.manche = borne(Math.round(-x / 0.01) * 0.01, BORNES.manche); this.juger(); this.ecrire(); return; }
    const p: P2 = [borne(Math.round(x / PAS) * PAS, BORNES.x), t.j === t.i ? 0 : borne(Math.round(y / PAS) * PAS, BORNES.y)], F = d.forme.map((q): P2 => [...q]); if (Math.abs(p[1]) < 0.0026) p[1] = 0; F[t.i] = p; if (t.j >= 0 && t.j !== t.i) F[t.j] = [p[0], -p[1]];
    if (simple(F) && aire(F) > 1e-4) { d.forme = F; this.juger(); this.ecrire(); }
  }

  // --- La feuille ---
  private get mx(): number { return this.zone.x + this.zone.l / 2; }
  private get my(): number { return this.zone.y + this.zone.h / 2; }
  private ecran([x, y]: P2): P2 { return [this.mx + (x - this.cu) * this.k, this.my - (y - this.cv) * this.k]; }
  private lieu(X: number, Y: number): P2 { return [this.cu + (X - this.mx) / this.k, this.cv - (Y - this.my) / this.k]; }
  private mesurer(): void {
    const { width: L, height: H } = this.ou.getBoundingClientRect(); if (!L) return; const [f, v, o] = ['.fiche', '.vues', '.outils'].map((q) => this.ou.querySelector(q)!.getBoundingClientRect()), dpr = Math.min(2, devicePixelRatio || 1), debout = L < H && f.top > H * 0.4, g = o.right || 20;
    this.zone = debout ? { x: g, y: 56, l: L - g - 8, h: v.top - 62 } : { x: g, y: 8, l: f.left - g, h: v.top - 12 };
    if (L !== this.L || H !== this.H) { [this.L, this.H] = [L, H]; this.toile.width = Math.round(L * dpr); this.toile.height = Math.round(H * dpr); this.sale = true; this.cadrer(true); }
  }
  private boite(): [number, number, number, number] {
    const f = this.fer; if (!f) { const l = (this.d as { long: number }).long / 2; return [-l, l, -0.12, this.vue === 'plan' ? 0.3 : 0.85]; }
    if (this.essai) { const b = this.bilan as Bilan, X = f.forme.map((p) => p[0]), y0 = Math.min(...f.forme.map((p) => p[1])), x1 = Math.max(...X), l = f.manche + x1; return b.geste === 'piquer' || b.geste === 'poignarder' ? [-f.manche - 0.45, x1 + 0.34, -0.22, 0.22] : [-f.manche - 0.05, x1 + 0.28, y0 - 0.3, 0.8 * l]; }
    const X = f.forme.map((p) => p[0]), Y = f.forme.map((p) => p[1]), long = Math.max(...X) - Math.min(...X), tout = this.entier || this.vue === 'volume' || f.manche < 1.2 * long; return [Math.min(tout ? -f.manche : -0.12, ...X), Math.max(0, ...X), Math.min(-0.03, ...Y), Math.max(0.03, ...Y)];
  }
  private cadrer(vite = false): void {
    const [x0, x1, y0, y1] = this.boite(), v = this.vue === 'volume', marge = v ? 1.25 : 1.16; this.vise = { u: (x0 + x1) / 2, v: (y0 + y1) / 2 + (this.essai || v ? 0.02 : 0), k: Math.max(60, Math.min((this.zone.l - 24) / ((x1 - x0) * marge), (this.zone.h - 30) / ((y1 - y0) * marge + (v ? 0.25 * (x1 - x0) : 0)))) };
    if (vite) { ({ u: this.cu, v: this.cv, k: this.k } = this.vise); this.vise = null; } this.sale = true;
  }
  private zoomer(f: number, X: number, Y: number): void { const [u, v] = this.lieu(X, Y); this.k = Math.min(4000, Math.max(60, this.k * f)); this.cu = u - (X - this.mx) / this.k; this.cv = v + (Y - this.my) / this.k; this.sale = true; }
  private ecouter(): void {
    const T = this.toile, ou = (e: PointerEvent): P2 => { const r = T.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; }; T.oncontextmenu = (e) => e.preventDefault();
    T.onpointerdown = (e) => {
      const [X, Y] = ou(e); T.setPointerCapture(e.pointerId); this.doigts.set(e.pointerId, { x: X, y: Y }); this.vise = null; if (this.volet) { this.volet = null; this.ecrire(); } if (this.essai) { this.finEssai(); return; }
      if (this.doigts.size > 1 || e.button) { this.lacher(false); this.tourne = null; this.glisse = true; return; } if (this.vue === 'volume') { this.tourne = e.pointerId; return; }
      const R = e.pointerType === 'mouse' ? 12 : 26, f = this.fer, i = this.outil === 'points' ? this.pres(X, Y, R) : -1, [bx, by] = f ? this.ecran([-f.manche, 0]) : [0, 0], bout = !!f && i < 0 && this.outil === 'points' && Math.hypot(bx - X, by - Y) < R;
      this.tenu = { id: e.pointerId, i: bout ? -2 : i, j: i >= 0 && this.miroir && f ? this.jumeau(f.forme, f.forme[i]) : -1, de: copie(this.d), X, Y, bouge: false }; this.sale = true;
    };
    T.onpointermove = (e) => {
      const [X, Y] = ou(e), q = this.doigts.get(e.pointerId); if (!q) return; const [dx, dy] = [X - q.x, Y - q.y], t = this.tenu;
      if (this.glisse) { const autre = [...this.doigts].find(([i]) => i !== e.pointerId)?.[1], k = autre ? 2 : 1; if (autre) this.zoomer(Math.hypot(X - autre.x, Y - autre.y) / Math.max(1, Math.hypot(q.x - autre.x, q.y - autre.y)), (q.x + autre.x) / 2, (q.y + autre.y) / 2); this.cu -= dx / k / this.k; this.cv += dy / k / this.k; this.sale = true; }
      else if (e.pointerId === this.tourne) { this.a += dx * 0.009; this.i = Math.min(1.5, Math.max(-1.2, this.i + dy * 0.008)); this.sale = true; }
      else if (t?.id === e.pointerId) { if (Math.hypot(X - t.X, Y - t.Y) > (e.pointerType === 'mouse' ? 4 : 9)) t.bouge = true; if (t.bouge && t.i !== -1) this.mener(X, Y); else if (t.bouge) { this.cu -= dx / this.k; this.cv += dy / this.k; this.sale = true; } }
      q.x = X; q.y = Y;
    };
    const fin = (e: PointerEvent, oui: boolean) => { this.doigts.delete(e.pointerId); if (!this.doigts.size) this.glisse = false; if (this.tourne === e.pointerId) this.tourne = null; const t = this.tenu; if (t?.id !== e.pointerId) return; this.lacher(oui); if (oui && !t.bouge) this.toucherPoint(t.X, t.Y, e.pointerType === 'mouse' ? 12 : 26); };
    T.onpointerup = (e) => fin(e, true); T.onpointercancel = (e) => fin(e, false); T.onwheel = (e) => { e.preventDefault(); const r = T.getBoundingClientRect(); this.vise = null; this.zoomer(Math.exp(-e.deltaY * 0.0015), e.clientX - r.left, e.clientY - r.top); };
  }
  private lacher(oui: boolean): void { const t = this.tenu; this.tenu = null; this.sale = true; if (!t?.bouge || t.i === -1) return; if (oui) { this.retenir(t.de); this.phrase = ''; } else this.d = t.de; this.garder(); }

  // --- Ce qu'elle dit ---
  private finEssai(): void { this.essai = null; this.cadrer(); this.sale = true; this.ecrire(); }
  private ecrire(): void {
    const { ou, d } = this, f = this.fer, tous = (s: string, q: (b: HTMLElement) => boolean) => ou.querySelectorAll<HTMLElement>(s).forEach((b) => b.setAttribute('aria-pressed', String(q(b)))), ecris = (k: string, t: string) => { ou.querySelector(`[data-dit=${k}]`)!.textContent = t; };
    ou.querySelectorAll<HTMLElement>('[data-pour]').forEach((b) => { b.style.display = b.dataset.pour === d.sorte ? '' : 'none'; });
    tous('[data-outil]', (b) => b.dataset.outil === this.outil && this.vue === 'plan'); tous('[data-vue]', (b) => b.dataset.vue === this.vue); tous('[data-metal]', (b) => b.dataset.metal === f?.m); tous('[data-volet]', (b) => b.dataset.volet === this.volet); tous('[data-miroir]', () => this.miroir); tous('[data-trempe]', () => !!f?.trempe);
    if (f) { ecris('e', mm(f.e)); ecris('manche', `${nb(f.manche * 100)} cm`); ecris('r', mm(f.r * 2)); } else if (d.sorte === 'arc') { ecris('long', `${nb(d.long, 2)} m`); ecris('large', mm(d.large)); ecris('ep', mm(d.e)); }
    (ou.querySelector('[data-annuler]') as HTMLButtonElement).disabled = !this.avant.length; ou.querySelectorAll<HTMLElement>('[data-pan]').forEach((p) => { p.hidden = p.dataset.pan !== this.volet; });
    const ex = ou.querySelector<HTMLElement>('[data-pan=modeles]')!; if (this.volet === 'modeles' && !ex.innerHTML) ex.innerHTML = MODELES.map((q, i) => { const m = q(); return `<button type="button" data-modele="${i}" aria-label="${sur(m.nom)}"><img alt="" src="${image(`arme/${i}`, () => (m.sorte === 'arc' ? new Arc(m) : plierArme(m)))}"><span>${sur(m.nom)}</span></button>`; }).join('');
    const e = this.essai, dire = ou.querySelector('.dit')!, touche = !f || (this.bilan as Bilan).coups > 0; ou.querySelector('[data-essayer] span')!.textContent = e ? 'Arrêter' : 'Essayer'; ou.querySelector('[data-forger] span')!.textContent = f ? 'Forger' : 'Façonner'; for (const q of ['essayer', 'forger']) (ou.querySelector(`[data-${q}]`) as HTMLButtonElement).disabled = !touche;
    const li = (t: string, v: string) => `<li>${t} <b>${v}</b></li>`;
    if (d.sorte === 'arc') { const b = this.bilan as BilanArc; dire.innerHTML = `<h2>L’arc</h2><output${b.tient ? '' : ' data-manque'}>${e?.dit && b.fibre > 1 ? 'Il casse en se tendant.' : b.dit}</output><ul>${li('Force à tendre', `${nb(b.force / 9.81)} kg`)}${li('Flèche', `${nb(b.vitesse)} m/s`)}${li('Portée', `${nb(b.portee)} m`)}${li('Poids', `${nb(b.masse * 1000)} g`)}</ul>${this.reste()}`; return; }
    const b = this.bilan as Bilan; dire.innerHTML = `<h2>${sur(maj(d.nom))}</h2>${this.phrase ? `<p>${this.phrase}</p>` : ''}<output${b.tient ? '' : ' data-manque'}>${b.dit}</output><ul>${li('Poids', `${nb(b.masse, 2)} kg`)}${li('Équilibre', `${nb(Math.abs(b.equilibre - d.manche) * 100)} cm ${b.equilibre > d.manche ? 'du manche' : 'sous le fer'}`)}${li('Un coup', `${nb(b.energie)} J`)}${li(b.entre > 0.005 ? 'Dans la chair' : 'Dans la chair', b.entre > 0.005 ? `${nb(b.entre * 100)} cm` : 'n’entre pas')}</ul>${this.reste()}`;
  }
  private reste(): string {
    const { lingots, bois } = besoin(this.d), l: [Sorte, number][] = this.d.sorte === 'arc' ? [['vert', 1], ['corde', 1]] : [[this.d.m, lingots], [bois, 1], ...(this.d.trempe ? [['plein', 1] as [Sorte, number]] : [])];
    return `<ul>${l.map(([s, n]) => { const a = this.porte?.(s); return `<li${a !== undefined && a < n ? ' data-manque' : ''}><b>${n}</b> ${(n > 1 ? MATIERES[s].pluriel : MATIERES[s].nom).replace(/^une? /, '')}${a !== undefined && a < n ? ` <small>(${a})</small>` : ''}</li>`; }).join('')}</ul>${this.d.sorte === 'fer' && this.porte ? `<p>À la forge, à ${nb(METAUX[this.d.m].mou)} degrés.</p>` : ''}`;
  }

  // --- Dessiner ---
  avancer(dt: number): void {
    if (!this.ouverte) return; this.mesurer(); const k = 1 - Math.exp(-dt * 10);
    if (this.vise) { const v = this.vise; this.cu += (v.u - this.cu) * k; this.cv += (v.v - this.cv) * k; this.k += (v.k - this.k) * k; if (Math.abs(v.k - this.k) < 0.5 && Math.abs(v.u - this.cu) + Math.abs(v.v - this.cv) < 1e-3) { this.cu = v.u; this.cv = v.v; this.k = v.k; this.vise = null; } this.sale = true; }
    if (this.essai) { const e = this.essai; e.t += Math.min(dt, 0.05); if (!e.dit && e.t > 1.5) { e.dit = true; this.ecrire(); } this.sale = true; if (e.t > 4.2) this.finEssai(); }
    if (this.sale) { this.sale = false; this.peindre(); }
  }
  private peindre(): void {
    const { x, toile } = this, dpr = toile.width / Math.max(1, this.L); x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, this.L, this.H); x.lineCap = x.lineJoin = 'round';
    if (this.vue === 'plan') { this.quadriller(); if (this.fer) this.plan(this.fer); else this.facettes([this.pliArc(0)], true); return; }
    this.facettes(this.essai ? this.epreuve(this.essai.t) : [this.d.sorte === 'arc' ? this.pliArc(0) : (this.plis ??= plierArme(this.d, 0))]);
  }
  private pliArc(tendu: number): Pliage { this.arc ??= new Arc(); if (this.d.sorte === 'arc') this.arc.regler(this.d); if (tendu) this.arc.tirer(tendu); return this.arc; }
  private quadriller(): void {
    const { x } = this, pas = this.k > 1600 ? 0.005 : this.k > 260 ? 0.01 : 0.05, [u0, v0] = this.lieu(0, this.H), [u1, v1] = this.lieu(this.L, 0); x.strokeStyle = CLAIR; x.lineWidth = 1;
    const t = (a: P2, b: P2, n: number) => { x.globalAlpha = n % 10 === 0 ? 0.13 : n % 5 === 0 ? 0.08 : 0.035; x.beginPath(); x.moveTo(...a); x.lineTo(...b); x.stroke(); };
    for (let n = Math.ceil(u0 / pas); n * pas < u1; n++) t(this.ecran([n * pas, v0]), this.ecran([n * pas, v1]), n); for (let n = Math.ceil(v0 / pas); n * pas < v1; n++) t(this.ecran([u0, n * pas]), this.ecran([u1, n * pas]), n); x.globalAlpha = 1;
  }
  private plan(f: Arme): void {
    const { x } = this, P = f.forme.map((p) => this.ecran(p)), n = P.length, b = this.bilan as Bilan, trace = () => { x.beginPath(); P.forEach((p, i) => (i ? x.lineTo(...p) : x.moveTo(...p))); x.closePath(); };
    const [a, c] = [this.ecran([-f.manche, f.r]), this.ecran([0, -f.r])]; x.fillStyle = '#8a6240'; x.fillRect(a[0], a[1], c[0] - a[0], c[1] - a[1]);
    trace(); x.fillStyle = TEINTES[f.m]; x.globalAlpha = 0.86; x.fill(); x.globalAlpha = 1;
    // Un côté aiguisé porte ses coups de lime, tournés vers l'intérieur.
    x.strokeStyle = CLAIR; for (let i = 0; i < n; i++) { const [p, q] = [P[i], P[(i + 1) % n]]; x.lineWidth = 1.2; x.globalAlpha = f.fil[i] ? 1 : 0.4; x.beginPath(); x.moveTo(...p); x.lineTo(...q); x.stroke(); if (!f.fil[i]) continue; const l = Math.hypot(q[0] - p[0], q[1] - p[1]) || 1, u: P2 = [(q[0] - p[0]) / l, (q[1] - p[1]) / l], N = Math.floor(l / 7); x.lineWidth = 1; x.globalAlpha = 0.7; x.beginPath(); for (let k = 1; k < N; k++) { const X = p[0] + u[0] * k * 7, Y = p[1] + u[1] * k * 7; x.moveTo(X, Y); x.lineTo(X + u[1] * 6 + u[0] * 2, Y - u[0] * 6 + u[1] * 2); } x.stroke(); } x.globalAlpha = 1;
    // Où elle s'équilibre sur un doigt.
    const e = this.ecran([b.equilibre - f.manche, 0]), y0 = Math.max(...P.map((p) => p[1]), c[1]) + 12; x.fillStyle = CLAIR; x.beginPath(); x.moveTo(e[0], y0); x.lineTo(e[0] - 6, y0 + 11); x.lineTo(e[0] + 6, y0 + 11); x.closePath(); x.fill();
    const [w, h] = [Math.max(...f.forme.map((p) => p[0])) - Math.min(...f.forme.map((p) => p[0])), Math.max(...f.forme.map((p) => p[1])) - Math.min(...f.forme.map((p) => p[1]))], X0 = Math.min(...P.map((p) => p[0])), X1 = Math.max(...P.map((p) => p[0])), Y0 = Math.min(...P.map((p) => p[1]));
    if (this.outil !== 'fil') for (const [i, p] of P.entries()) { const t = this.tenu?.i === i; x.beginPath(); x.arc(p[0], p[1], t ? 8 : 5, 0, 7); x.fillStyle = t ? CLAIR : '#14171f'; x.fill(); x.lineWidth = 1.4; x.strokeStyle = CLAIR; x.stroke(); }
    if (this.outil === 'points') { const m = this.ecran([-f.manche, 0]); x.beginPath(); x.rect(m[0] - 5, m[1] - 5, 10, 10); x.fillStyle = '#14171f'; x.fill(); x.strokeStyle = CLAIR; x.lineWidth = 1.4; x.stroke(); }
    this.mot(`${nb(w * 100, 1)} × ${nb(h * 100, 1)} cm`, (X0 + X1) / 2, Math.max(16, Y0 - 18)); if (this.tenu?.i === -2) this.mot(`manche ${nb(f.manche * 100)} cm`, Math.max(60, a[0] + 40), a[1] - 16);
  }
  private mot(t: string, X: number, Y: number): void { const { x } = this; x.font = '600 13px system-ui, sans-serif'; x.textAlign = 'center'; x.textBaseline = 'middle'; x.strokeStyle = '#0f1118'; x.lineWidth = 4; x.strokeText(t, X, Y); x.fillStyle = CLAIR; x.fillText(t, X, Y); }
  /** L'épreuve : un vrai coup dans une botte de paille, ou la corde que l'on tire. Ce qui doit céder cède au choc. */
  private epreuve(t: number): Pliage[] {
    const d = this.d; if (d.sorte === 'arc') {
      const b = this.bilan as BilanArc, rompt = b.fibre > 1 ? b.recule / b.fibre : 9, k = t < 1.5 ? doux(t / 1.5) : t < 2.4 ? 1 : 1 - doux((t - 2.4) / 0.12), r = b.recule * 0.75 * k; if (r < rompt * 0.75 && !(t > 1.5 && b.fibre > 1)) return [this.pliArc(Math.max(1e-3, r))];
      // Une branche se rompt : son bout tombe, retenu par la corde.
      const p = this.pliArc(0.75 * rompt), s = Math.min(1.2, Math.max(0, t - 0.6)), q = new Pliage().ajouter(p, ([x, y, z]) => (x > d.long * 0.22 ? [d.long * 0.22 + (x - d.long * 0.22) * Math.cos(1.6 * s) + 0.02, y - (x - d.long * 0.22) * Math.sin(1.6 * s) - 0.2 * s * s, z + 0.05 * s] : [x, y * (1 - 0.6 * Math.min(1, s)), z])); return [q];
    }
    const b = this.bilan as Bilan, p = (this.plis ??= plierArme(d, 0)), estoc = b.geste === 'piquer' || b.geste === 'poignarder', leve = doux(t / 0.8), coup = Math.min(1, Math.max(0, (t - 0.95) / (estoc ? 0.22 : 0.18))) ** 2, apres = Math.max(0, t - (estoc ? 1.17 : 1.13)), xs = d.forme.map((q) => q[0]), ys = d.forme.map((q) => q[1]), [x1, y0] = [Math.max(...xs), Math.min(...ys)], entre = b.cede ? 0.01 : Math.min(0.16, b.entre), ox = -d.manche + 0.1 - 0.5, ang = 1.15 * leve * (1 - coup), av = 0.45 * leve * (1 - coup);
    // Elle plie au talon, s'y brise, ou c'est le manche qui part.
    const f = b.cede ? Math.min(1, apres / 0.12) : 0, casse = b.cede === 'manche' || (b.cede === 'lame' && (d.m === 'bronze' || (d.m === 'acier' && d.trempe))), xc = b.cede === 'manche' ? -d.manche * 0.55 : Math.max(0.03, x1 * 0.4), enFil = x1 > -y0, chute = casse ? Math.max(0, apres - 0.05) : 0;
    const pose = ([x, y, z]: P3): P3 => {
      if (f && casse && (b.cede === 'manche' || enFil ? x > xc : y < y0 * 0.45)) { const w = Math.min(1.4, chute * 2.2); const [u, v] = [x - xc, y]; x = xc + u * Math.cos(w) - v * Math.sin(w) * 0.4 + 0.12 * chute; y = v * Math.cos(w) + u * Math.sin(w) * 0.5 - Math.min(0.32, 1.6 * chute * chute); z += 0.2 * chute; }
      else if (f && !casse) { const s = enFil ? Math.max(0, x - 0.02) / x1 : Math.max(0, -y - 0.02) / Math.max(0.05, -y0); z += f * 0.55 * s * s * (enFil ? x1 : -y0); if (enFil) x -= f * 0.18 * s * s * x1; }
      return estoc ? [x - av, y, z] : [ox + (x - ox) * Math.cos(ang) - y * Math.sin(ang), (x - ox) * Math.sin(ang) + y * Math.cos(ang), z];
    };
    const B = new Pliage(), c: P3 = estoc ? [x1 - entre + 0.17, 0, 0] : [xs[ys.indexOf(y0)] * 0.5 + x1 * 0.5 * (enFil ? 1 : 0), y0 + entre - 0.15 + (b.cede ? 0.01 : 0), 0], [lx, ly, lz] = estoc ? [0.17, 0.2, 0.2] : [0.24, 0.15, 0.17], ecrase = !estoc && b.entre < 0.005 && apres ? 0.035 * Math.min(1, apres / 0.1) : 0, rang = (z: number, k: number): P3[] => Array.from({ length: 9 }, (_, i) => { const a = (i / 9) * 2 * Math.PI, Y = Math.sin(a) * ly * k; return [c[0] + Math.cos(a) * lx * k, c[1] + (Y > 0 ? Y * (1 - ecrase / ly) - ecrase * 0.4 : Y), z]; });
    B.tendre([rang(-lz, 0.86), rang(-lz * 0.45, 1), rang(lz * 0.45, 0.98), rang(lz, 0.88)], (i, k) => nuance(PAILLE[(i + k) % 3], 0.92 + 0.12 * ((i * 7 + k * 3) % 5) / 5)); for (const s of [-0.45, 0.45]) B.tendre([rang(lz * s - 0.012, 1.02), rang(lz * s + 0.012, 1.02)], 0x8a6a3c, [false, false]);
    return [B, new Pliage().ajouter(p, pose)];
  }
  /** Les vraies facettes, vues d'ici. */
  private facettes(L: Pliage[], plat = false): void {
    const { x } = this, [a, e] = plat ? [0, 0] : [this.a, this.i], [c, s, C, S] = [Math.cos(a), Math.sin(a), Math.cos(e), Math.sin(e)], l = unite([-0.45, 0.72, 0.55]), T: { z: number; v: P3[]; c: string }[] = []; x.lineWidth = 0.8;
    const M = (q: P3): P3 => { const [u, w] = [q[0] - this.cu, q[1] - this.cv], X = u * c + q[2] * s, Z = -u * s + q[2] * c; return [X, w * C - Z * S, w * S + Z * C]; };
    for (const o of L) { const V = o.points.map(M); for (const f of o.facettes) { const [A, B, D] = [V[f.a], V[f.b], V[f.c]], n = unite(croix(moins(B, A), moins(D, A))), k = n[2] < 0 ? -1 : 1, jour = 0.5 + 0.7 * Math.max(0, k * (n[0] * l[0] + n[1] * l[1] + n[2] * l[2])); T.push({ z: A[2] + B[2] + D[2], v: [A, B, D], c: `rgb(${[16, 8, 0].map((h) => Math.min(255, Math.round(((f.couleur >> h) & 255) * jour))).join()})` }); } }
    T.sort((p, q) => p.z - q.z); for (const { c: t, v } of T) { x.fillStyle = x.strokeStyle = t; x.beginPath(); v.forEach((q, i) => { const X = this.mx + q[0] * this.k, Y = this.my - q[1] * this.k; if (i) x.lineTo(X, Y); else x.moveTo(X, Y); }); x.closePath(); x.fill(); x.stroke(); }
  }
}
