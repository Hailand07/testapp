import { MATIERES, type Sorte } from '../marcheur/sac';
import { boite, copie, debit, dist, ETOFFES, LIMITES, ligne, masse, MODELES, normaliser, plancher, ranger, surLaLigne, tendre, vide, type Dessin, type Etoffe, type P3 } from '../marcheur/forme';
import { avis, Tenue, type Avis } from '../marcheur/tenue';
import { batir } from './bati';
import type { Picto } from './pictos';
import { croix, moins, Pliage, unite } from './pliage';
import { image } from './vignette';
import './table.css';

/**
 * La table de dessin : on trace de face, de profil ou de dessus, la forme se monte aussitôt en 3D.
 * L'assistant compte les pièces, dit ce qu'elle porte et montre la pièce qui céderait la première ; il prévient, il n'empêche jamais (VISION §7 ter).
 */
type Outil = Etoffe | 'gomme';
type Regard = 'face' | 'profil' | 'dessus' | 'volume';
const VUES: Record<Regard, { a: number; e: number; nom: string }> = { face: { a: 0, e: 0, nom: 'De face' }, profil: { a: Math.PI / 2, e: 0, nom: 'De profil' }, dessus: { a: 0, e: Math.PI / 2, nom: 'De dessus' }, volume: { a: 0.62, e: 0.42, nom: 'En 3D' } };
const NOMS: Record<Outil, string> = { baton: 'Bâton', buche: 'Bûche', planche: 'Plancher', corde: 'Corde', gomme: 'Effacer' };
const AIDES: Record<Outil, string> = {
  baton: 'Tire d’un point à l’autre. De face, un appui sur un point relie les deux côtés.', buche: 'Lourde et solide : tire d’un point à l’autre.', corde: 'Elle ne travaille qu’en tirant.',
  planche: 'De face, glisse le long d’une barre : les planches vont d’un côté à l’autre.', gomme: 'Touche une pièce pour l’ôter.',
};
const PAS = 0.05, CLE = 'axiome.table', sur = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const dit = (m: number, n = 2) => m.toLocaleString('fr-FR', { minimumFractionDigits: n, maximumFractionDigits: n });
const POIDS = 9.81;

export class Table {
  private d: Dessin; private avant: Dessin[] = [];
  private outil: Outil = 'baton'; private vue: Regard = 'face'; private deux = true;
  /** Le regard : d'où l'on voit, et ce qui est au milieu de la feuille. */
  private a = 0; private e = 0; private va = 0; private ve = 0; private cu = 0; private cv = 0.4; private k = 300; private vise: { u: number; v: number; k: number } | null = null;
  private trait: { id: number; de: P3; a: P3; X: number; Y: number; bouge: boolean; du: boolean } | null = null;
  private doigts = new Map<number, { x: number; y: number }>(); private glisse: number | null = null; private tourne: number | null = null;
  private avis: Avis | null = null; private attend = 0; private sale = true; private modeles = false;
  private essai: { t: Tenue; F: number; rompu: number; fini: number; porte: number; y: number; vy: number } | null = null;
  private toile: HTMLCanvasElement; private x: CanvasRenderingContext2D; private L = 0; private H = 0;
  /** Ce que porte celui qui bâtit ; `null` : le Marcheur a tout. */
  porte: ((s: Sorte) => number) | null = null; g = POIDS;

  constructor(private ou: HTMLElement, picto: (n: Picto) => string, private o: { poser(d: Dessin): void; fermer(): void }) {
    let d: Dessin | null = null; try { d = normaliser(JSON.parse(localStorage.getItem(CLE) ?? 'null')); } catch { /* rien de gardé */ }
    this.d = d?.pieces.length ? d : MODELES[0]();
    const b = (attr: string, p: Picto, nom: string, cl = '') => `<button type="button" ${attr} class="${cl}" aria-label="${nom}" title="${nom}">${picto(p)}</button>`;
    ou.innerHTML = `<canvas></canvas>
      <div class="outils" role="group" aria-label="Avec quoi dessiner">${(['baton', 'buche', 'planche', 'corde', 'gomme'] as const).map((q) => b(`data-outil="${q}"`, q, NOMS[q])).join('')}</div>
      <div class="vues" role="group" aria-label="D’où l’on regarde">${(Object.keys(VUES) as Regard[]).map((v) => b(`data-vue="${v}"`, v, VUES[v].nom)).join('')}<i></i>${b('data-deux', 'miroir', 'Les deux côtés à la fois')}<span class="large">${b('data-large="-1"', 'moins', 'Moins large')}<output data-dit="large"></output>${b('data-large="1"', 'plus', 'Plus large')}</span><i></i>${b('data-annuler', 'annuler', 'Annuler')}${b('data-cadrer', 'cadrer', 'Tout voir')}${b('data-modeles', 'modeles', 'Partir d’un exemple')}</div>
      <div class="exemples" hidden></div>
      <div class="fiche"><div class="dit"></div><div class="faire"><button type="button" data-essayer>${picto('poids')}<span>Essayer</span></button><button type="button" data-poser data-fait>${picto('pose')}<span>Bâtir ici</span></button></div></div>
      <button type="button" class="rond clore" data-clore aria-label="Fermer la table" title="Fermer la table">${picto('fermer')}</button>`;
    this.toile = ou.querySelector('canvas')!; this.x = this.toile.getContext('2d')!;
    ou.addEventListener('click', (e) => { const q = (e.target as HTMLElement).closest<HTMLElement>('button'); if (q) this.toucher(q.dataset); });
    this.ecouter(); this.regarder('face'); this.ecrire();
  }
  get ouverte(): boolean { return !this.ou.hidden; }
  get dessin(): Dessin { return this.d; }
  ouvrir(): void { this.ou.hidden = false; this.essai = null; this.sale = true; this.mesurer(); this.cadrer(true); this.juger(); this.ecrire(); }

  // --- Les gestes ---
  private changer(f: (d: Dessin) => boolean): boolean {
    const d = copie(this.d); if (!f(d)) return false;
    if (d.pieces.length > LIMITES.pieces || d.noeuds.length > LIMITES.noeuds || !normaliser(d)) { this.phrase = 'Trop grand pour ces pièces.'; this.ecrire(); return false; }
    this.avant.push(this.d); if (this.avant.length > 60) this.avant.shift();
    d.nom = 'ta forme'; this.d = d; this.phrase = ''; this.garder(); return true;
  }
  private garder(): void { try { localStorage.setItem(CLE, JSON.stringify(this.d)); } catch { /* la place manque */ } this.sale = true; this.avis = null; this.attend = 0.18; this.ecrire(); }
  private phrase = '';
  private toucher(q: DOMStringMap): void {
    if (q.outil) { this.outil = q.outil as Outil; this.phrase = AIDES[this.outil]; }
    else if (q.vue) this.regarder(q.vue as Regard);
    else if ('deux' in q) this.deux = !this.deux;
    else if (q.large) this.elargir(+q.large);
    else if ('annuler' in q) { const d = this.avant.pop(); if (d) { this.d = d; this.phrase = ''; this.garder(); } }
    else if ('cadrer' in q) this.cadrer();
    else if ('modeles' in q) this.modeles = !this.modeles;
    else if (q.modele) { const d = q.modele === 'vide' ? vide() : MODELES[+q.modele](); this.avant.push(this.d); this.d = d; this.modeles = false; this.phrase = q.modele === 'vide' ? AIDES[this.outil] : ''; this.garder(); this.cadrer(); }
    else if ('essayer' in q) { if (this.essai) this.finEssai(); else this.essayer(); return; }
    else if ('poser' in q) { if (this.d.pieces.length) this.o.poser(copie(this.d)); return; }
    else if ('clore' in q) { this.o.fermer(); return; }
    if (!('modeles' in q)) this.modeles = false;
    if (this.essai) this.finEssai();
    this.ecrire();
  }
  private get large(): number { return Math.max(0, ...this.d.noeuds.map((p) => Math.abs(p[2]))) || this.demi; }
  private demi = 0.2;
  private elargir(s: number): void {
    const w = this.large, n = Math.round((w + s * 0.025) / 0.025) * 0.025; if (n < 0.05 || n > 2) return;
    if (!this.d.noeuds.some((p) => p[2])) { this.demi = n; return; }
    if (!this.changer((d) => { for (const p of d.noeuds) p[2] = Math.round(p[2] * (n / w) * 1000) / 1000; return true; })) this.phrase = 'Une planche ou un bâton ne va pas plus loin.'; else this.demi = n;
  }
  private regarder(v: Regard): void { this.vue = v; const { a, e } = VUES[v]; this.va = a; this.ve = e; this.cadrer(); }

  // --- De l'espace à la feuille ---
  private axes(a = this.a, e = this.e): [P3, P3, P3] { const [c, s, C, S] = [Math.cos(a), Math.sin(a), Math.cos(e), Math.sin(e)]; return [[c, 0, -s], [-s * S, C, -c * S], [s * C, S, c * C]]; }
  private point(p: P3, [r, h, f] = this.axes()): [number, number, number] { const D = (q: P3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2]; return [this.mx + (D(r) - this.cu) * this.k, this.my - (D(h) - this.cv) * this.k, D(f)]; }
  /** La place libre de la feuille, entre les boutons et la fiche. */
  private zone = { x: 0, y: 0, l: 1, h: 1 };
  private get mx(): number { return this.zone.x + this.zone.l / 2; }
  private get my(): number { return this.zone.y + this.zone.h / 2; }
  private mesurer(): void {
    const { width: L, height: H } = this.ou.getBoundingClientRect(); if (!L) return;
    const f = this.ou.querySelector('.fiche')!.getBoundingClientRect(), v = this.ou.querySelector('.vues')!.getBoundingClientRect(), o = this.ou.querySelector('.outils')!.getBoundingClientRect(), dpr = Math.min(2, devicePixelRatio || 1), haut = L < H && f.top > H * 0.4;
    // La fiche est à droite, ou en bas quand l'écran est debout.
    this.zone = haut ? { x: o.right, y: 56, l: L - o.right - 8, h: v.top - 62 } : { x: o.right, y: 8, l: f.left - o.right, h: v.top - 12 };
    if (L !== this.L || H !== this.H) { [this.L, this.H] = [L, H]; this.toile.width = Math.round(L * dpr); this.toile.height = Math.round(H * dpr); this.sale = true; this.cadrer(true); }
  }
  private cadrer(vite = false): void {
    const [r, h] = this.axes(this.va, this.ve), m = boite(this.d), P: P3[] = []; for (const x of [m[0][0], m[1][0]]) for (const y of [0, m[1][1]]) for (const z of [m[0][2], m[1][2]]) P.push([x, y, z]);
    const D = (p: P3, q: P3) => p[0] * q[0] + p[1] * q[1] + p[2] * q[2], U = P.map((p) => D(p, r)), V = P.map((p) => D(p, h)), [u0, u1, v0, v1] = [Math.min(...U), Math.max(...U), Math.min(...V), Math.max(...V)];
    const k = Math.min(this.zone.l / Math.max(0.9, (u1 - u0) * 1.22), this.zone.h / Math.max(0.62, (v1 - v0) * 1.3));
    this.vise = { u: (u0 + u1) / 2, v: (v0 + v1) / 2 || 0.25, k: Math.max(20, k) };
    if (vite) { this.cu = this.vise.u; this.cv = this.vise.v; this.k = this.vise.k; this.a = this.va; this.e = this.ve; this.vise = null; }
    this.sale = true;
  }
  private get plate(): boolean { return this.vue !== 'volume'; }
  /** Le point visé : un point de la forme, une barre, sinon la grille. `pres` : à quelle profondeur on dessine. */
  private viser(X: number, Y: number, doigt: boolean, de: P3 | null): { p: P3; du: boolean } | null {
    const A = this.axes(), R = doigt ? 24 : 13, prof = (p: P3) => p[0] * A[2][0] + p[1] * A[2][1] + p[2] * A[2][2];
    let best: P3 | null = null, w = Infinity;
    for (const p of this.d.noeuds) { const [x, y, z] = this.point(p, A), d = Math.hypot(x - X, y - Y); if (d > R) continue; const c = d + (de ? 8 * Math.abs(prof(de) - z) : -4 * z); if (c < w) { w = c; best = p; } }
    if (best) return { p: [...best], du: true };
    if (!this.plate) {
      // En 3D, on ne trace qu'entre des points ou le long d'une barre.
      let r: P3 | null = null, m = R * 0.8; for (const q of this.d.pieces) if (q.c === undefined) { const [a, b] = [this.d.noeuds[q.a], this.d.noeuds[q.b]], [ax, ay] = this.point(a, A), [bx, by] = this.point(b, A), n = (bx - ax) ** 2 + (by - ay) ** 2 || 1, t = Math.min(1, Math.max(0, ((X - ax) * (bx - ax) + (Y - ay) * (by - ay)) / n)), d = Math.hypot(ax + (bx - ax) * t - X, ay + (by - ay) * t - Y); if (d < m) { m = d; const s = dist(a, b), l = Math.round((t * s) / PAS) * PAS / s; r = [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * Math.min(1, l)) as P3; } }
      return r ? { p: r, du: true } : null;
    }
    const u = this.cu + (X - this.mx) / this.k, v = this.cv - (Y - this.my) / this.k, m = boite(this.d), G = (x: number) => Math.round(x / PAS) * PAS;
    const p: P3 = this.vue === 'face' ? [G(u), G(v), de ? de[2] : this.deux ? this.large : 0] : this.vue === 'profil' ? [de ? de[0] : 0, G(v), G(-u)] : [G(u), de ? de[1] : m[1][1], G(-v)];
    p[1] = Math.min(LIMITES.haut, Math.max(0, p[1])); for (const i of [0, 2]) p[i] = Math.min(LIMITES.long, Math.max(-LIMITES.long, p[i]));
    // Sur une barre penchée, le trait s'accroche à elle plutôt qu'à la grille.
    for (const q of this.d.pieces) if (q.c === undefined) { const [a, b] = [this.d.noeuds[q.a], this.d.noeuds[q.b]]; if (Math.abs(prof(a) - prof(p)) > 0.01 || Math.abs(prof(b) - prof(p)) > 0.01 || surLaLigne(a, b, p)) continue; const L = dist(a, b), w = this.vue === 'face' ? [u, v, p[2]] as P3 : this.vue === 'profil' ? [p[0], v, -u] as P3 : [u, p[1], -v] as P3, t = Math.min(L, Math.max(0, ligne(a, b, w))), s = [0, 1, 2].map((i) => a[i] + ((b[i] - a[i]) * t) / L) as P3; if (dist(s, w) * this.k < R * 0.6) return { p: s, du: false }; }
    return { p, du: false };
  }
  private piece(X: number, Y: number, R: number): number {
    const A = this.axes(); let [r, w] = [-1, R];
    this.d.pieces.forEach((q, i) => {
      const P = (q.c === undefined ? [q.a, q.b] : [q.a, q.b, q.c, q.d!]).map((n) => this.point(this.d.noeuds[n], A));
      let d = 1e9; for (let j = 0; j < (P.length === 2 ? 1 : 4); j++) { const [a, b] = [P[j], P[(j + 1) % P.length]], n = (b[0] - a[0]) ** 2 + (b[1] - a[1]) ** 2 || 1, t = Math.min(1, Math.max(0, ((X - a[0]) * (b[0] - a[0]) + (Y - a[1]) * (b[1] - a[1])) / n)); d = Math.min(d, Math.hypot(a[0] + (b[0] - a[0]) * t - X, a[1] + (b[1] - a[1]) * t - Y)); }
      if (P.length === 4) { let sens = 0, dedans = true; for (let j = 0; j < 4; j++) { const [a, b] = [P[j], P[(j + 1) % 4]], c = Math.sign((b[0] - a[0]) * (Y - a[1]) - (b[1] - a[1]) * (X - a[0])); if (sens && c && c !== sens) dedans = false; sens ||= c; } if (dedans && !this.plate) d = Math.min(d, R * 0.6); }
      if (d < w) { w = d; r = i; }
    });
    return r;
  }
  private miroir = (p: P3): P3 => [p[0], p[1], -p[2]];
  private effacer(i: number): void {
    this.changer((d) => {
      const q = d.pieces[i], P = [q.a, q.b, ...(q.c === undefined ? [] : [q.c, q.d!])].map((n) => d.noeuds[n]), la = (l: P3[]) => (o: Dessin['pieces'][number]) => o.m === q.m && [o.a, o.b, ...(o.c === undefined ? [] : [o.c, o.d!])].every((n) => l.some((p) => dist(p, d.noeuds[n]) < 0.01));
      const [x, y] = [la(P), la(P.map(this.miroir))]; d.pieces = d.pieces.filter((o) => !(x(o) || (this.deux && y(o)))); ranger(d); return true;
    });
  }
  private tracer(de: P3, a: P3): void {
    const m = this.outil as Etoffe, deux = this.deux;
    this.changer((d) => {
      if (m === 'planche') {
        // De face, d'un côté à l'autre ; ailleurs, le rectangle que l'on a tracé.
        if (this.vue === 'face') { const w = Math.abs(de[2]) || this.large; if (plancher(d, [de[0], de[1], -w], [a[0], a[1], -w], [a[0], a[1], w], [de[0], de[1], w])) return true; }
        else if (this.vue !== 'profil' && Math.abs(de[1] - a[1]) < 0.01) { const [x0, x1, z0, z1] = [Math.min(de[0], a[0]), Math.max(de[0], a[0]), Math.min(de[2], a[2]), Math.max(de[2], a[2])], y = de[1]; if (z1 - z0 <= x1 - z0 && plancher(d, [x0, y, z0], [x1, y, z0], [x1, y, z1], [x0, y, z1])) return true; if (plancher(d, [x0, y, z0], [x0, y, z1], [x1, y, z1], [x1, y, z0])) return true; }
        this.phrase = 'Une planche fait un demi-mètre : rapproche ses deux appuis.'; return false;
      }
      let n = tendre(d, m, de, a); if (deux && (de[2] || a[2])) n += tendre(d, m, this.miroir(de), this.miroir(a));
      return n > 0;
    });
  }
  /** Un appui sur un point, de face : la barre qui relie les deux côtés à cet endroit ; un second l'ôte. */
  private relier(p: P3): void {
    if (this.vue !== 'face' || !p[2] || this.outil === 'planche' || this.outil === 'gomme') return;
    const q = this.miroir(p), m = this.outil, i = this.d.pieces.findIndex((o) => o.c === undefined && [o.a, o.b].every((n) => dist(this.d.noeuds[n], p) < 0.01 || dist(this.d.noeuds[n], q) < 0.01));
    if (i >= 0) this.effacer(i); else this.changer((d) => tendre(d, m, p, q) > 0);
  }
  private ecouter(): void {
    const T = this.toile, ou = (e: PointerEvent): [number, number] => { const r = T.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    T.oncontextmenu = (e) => e.preventDefault();
    T.onpointerdown = (e) => {
      const [X, Y] = ou(e), doigt = e.pointerType !== 'mouse'; T.setPointerCapture(e.pointerId); this.doigts.set(e.pointerId, { x: X, y: Y }); this.modeles = false; this.vise = null;
      if (this.essai) { this.finEssai(); return; }
      // Deux doigts, ou le bouton droit : la feuille glisse et s'agrandit.
      if (this.doigts.size === 2 || e.button === 1 || e.button === 2) { this.trait = null; this.tourne = null; this.glisse = e.pointerId; this.sale = true; return; }
      if (this.doigts.size > 2) return;
      if (this.outil === 'gomme') { const i = this.piece(X, Y, doigt ? 26 : 12); if (i >= 0) this.effacer(i); else if (!this.plate) this.tourne = e.pointerId; return; }
      const v = this.viser(X, Y, doigt, null); if (!v) { this.tourne = e.pointerId; return; }
      this.trait = { id: e.pointerId, de: v.p, a: v.p, X, Y, bouge: false, du: v.du }; this.sale = true;
    };
    T.onpointermove = (e) => {
      const [X, Y] = ou(e), q = this.doigts.get(e.pointerId); if (!q) return; const [dx, dy] = [X - q.x, Y - q.y];
      if (this.glisse !== null) {
        const l = [...this.doigts.entries()], autre = l.find(([i]) => i !== e.pointerId)?.[1];
        if (autre) { const [d0, d1] = [Math.hypot(q.x - autre.x, q.y - autre.y), Math.hypot(X - autre.x, Y - autre.y)], [cx, cy] = [(q.x + autre.x) / 2, (q.y + autre.y) / 2]; this.zoomer(d1 / Math.max(1, d0), cx, cy); this.cu -= dx / 2 / this.k; this.cv += dy / 2 / this.k; }
        else { this.cu -= dx / this.k; this.cv += dy / this.k; }
        this.sale = true;
      } else if (e.pointerId === this.tourne) { this.va = this.a -= dx * 0.009; this.ve = this.e = Math.min(1.5, Math.max(-0.2, this.e + dy * 0.008)); this.sale = true; }
      else if (this.trait?.id === e.pointerId) {
        const t = this.trait; if (Math.hypot(X - t.X, Y - t.Y) > (e.pointerType === 'mouse' ? 5 : 12)) t.bouge = true;
        const v = this.viser(X, Y, e.pointerType !== 'mouse', t.de); if (v && t.bouge) t.a = v.p; this.sale = true;
      }
      q.x = X; q.y = Y;
    };
    T.onpointerup = T.onpointercancel = (e) => {
      this.doigts.delete(e.pointerId); if (e.pointerId === this.tourne) this.tourne = null;
      if (this.glisse !== null) { if (!this.doigts.size) this.glisse = null; return; }
      const t = this.trait; if (t?.id !== e.pointerId) return; this.trait = null; this.sale = true;
      if (e.type === 'pointercancel') return;
      if (t.bouge && dist(t.de, t.a) > 0.03) this.tracer(t.de, t.a); else if (!t.bouge && t.du) this.relier(t.de);
    };
    T.addEventListener('wheel', (e) => { e.preventDefault(); const r = T.getBoundingClientRect(); this.vise = null; this.zoomer(Math.exp(-e.deltaY * 0.0012), e.clientX - r.left, e.clientY - r.top); }, { passive: false });
    this.ou.addEventListener('keydown', (e) => { if (e.key === 'Escape') this.o.fermer(); else if ((e.ctrlKey || e.metaKey) && e.key === 'z') { e.preventDefault(); this.toucher({ annuler: '' }); } });
  }
  private zoomer(f: number, X: number, Y: number): void { const k = Math.min(1600, Math.max(25, this.k * f)), [u, v] = [this.cu + (X - this.mx) / this.k, this.cv - (Y - this.my) / this.k]; this.k = k; this.cu = u - (X - this.mx) / k; this.cv = v + (Y - this.my) / k; this.sale = true; }

  // --- L'assistant ---
  private juger(): void { this.avis = avis(this.d, undefined, this.g); this.sale = true; }
  /** Des pierres s'ajoutent là où elle porte le moins, jusqu'à ce qu'elle cède : on voit par où. */
  private essayer(): void { if (!this.avis) this.juger(); const { ou } = this.avis!; if (!this.d.pieces.length) return; this.essai = { t: new Tenue(this.d, undefined, this.g), F: ou ? 5 : 0, rompu: 0, fini: 0, porte: 0, y: ou ? ou[1] : 0, vy: 0 }; if (this.vue !== 'volume') this.regarder('volume'); this.ecrire(); }
  private finEssai(): void { this.essai = null; this.sale = true; this.ecrire(); }
  private suivreEssai(dt: number): void {
    const s = this.essai!, p = this.avis?.ou, max = 2500;
    if (!s.rompu && p) s.F = Math.min(max, s.F + dt * Math.max(14, s.F * 0.42));
    const d = p && !s.t.tombe ? s.t.dessous(p[0], p[2]) : null, reste = p && s.fini < 1.2;
    if (p) { if (d || (!s.t.tombe && !s.t.planchers.length)) s.y = d ? d.y : p[1]; else { s.vy -= this.g * dt; s.y = Math.max(0.02, s.y + s.vy * dt); if (s.y <= 0.02) s.vy = 0; } }
    s.t.avancer(dt, reste ? [{ x: p[0], y: s.y, z: p[2], F: s.F * this.g, H: [s.F * this.g * 0.04, s.F * this.g * 0.04] }] : []);
    if (!s.rompu) { if (s.t.evenements.some((e) => e.quoi !== 'lien')) s.rompu = 1; else s.porte = s.F; }
    if (s.rompu) s.fini += dt; const k = Math.round(s.F); this.ou.querySelector('.dit output')!.textContent = s.rompu ? `Cède sous ${Math.round(s.porte)} kg.` : p ? `${k} kg…` : 'Se couche sans rien porter.';
    if ((s.rompu && s.t.calme && s.fini > 1.5) || s.fini > 7 || s.F >= max) { this.phrase = s.rompu ? `A cédé sous ${Math.round(s.porte)} kg.` : `Porte plus de ${max} kg.`; this.finEssai(); }
    this.sale = true;
  }
  private ecrire(): void {
    const { ou, d } = this, m = boite(d), { besoin } = debit(d), v = this.avis;
    ou.querySelectorAll<HTMLElement>('[data-outil]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.outil === this.outil)));
    ou.querySelectorAll<HTMLElement>('[data-vue]').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.vue === this.vue)));
    ou.querySelector('[data-deux]')!.setAttribute('aria-pressed', String(this.deux)); ou.querySelector('[data-dit=large]')!.textContent = `${dit(this.large * 2)} m`;
    (ou.querySelector('[data-annuler]') as HTMLButtonElement).disabled = !this.avant.length;
    const ex = ou.querySelector<HTMLElement>('.exemples')!; ex.hidden = !this.modeles;
    if (this.modeles && !ex.innerHTML) ex.innerHTML = MODELES.map((f, i) => { const q = f(); return `<button type="button" data-modele="${i}" aria-label="${sur(q.nom)}"><img alt="" src="${image(`forme/${i}`, () => batir(new Tenue(q)).plis)}"><span>${sur(q.nom)}</span></button>`; }).join('') + '<button type="button" data-modele="vide" aria-label="Une feuille blanche"><i></i><span>feuille blanche</span></button>';
    const il = Object.entries(besoin) as [Sorte, number][], a = this.porte, court = (s: Sorte) => ({ baton: 'bâtons', buche: 'bûches', corde: 'cordes', planche: 'planches' } as Partial<Record<Sorte, string>>)[s] ?? MATIERES[s].pluriel;
    const biais = d.pieces.some((p) => { const [A, B] = [d.noeuds[p.a], d.noeuds[p.b]]; return p.c === undefined && Math.abs(A[1] - B[1]) > 0.04 && Math.hypot(A[0] - B[0], A[2] - B[2]) > 0.04; });
    const mot = this.essai ? '…' : this.phrase || (!d.pieces.length ? AIDES[this.outil] : !v ? '…' : v.quoi);
    ou.querySelector('.dit')!.innerHTML = `<h2>${sur(d.nom[0].toUpperCase() + d.nom.slice(1).replace(/^(e|a) /, '$1 '))}</h2>${d.pieces.length ? `<p>${dit(m[1][0] - m[0][0])} × ${dit(m[1][2] - m[0][2])} m, haut de ${dit(m[1][1])} m, ${Math.round(masse(d))} kg</p>` : ''}<ul>${il.map(([s, n]) => `<li${a && a(s) < n ? ' data-manque' : ''}><b>${n}</b> ${court(s)}${a ? ` <small>(tu en as ${a(s)})</small>` : ''}</li>`).join('')}</ul><output>${sur(mot)}</output>${v && !v.tient && !this.phrase && !this.essai && d.pieces.length ? `<p>${v.faible !== null ? 'La pièce fendue céderait la première. ' : ''}${biais ? '' : 'Une barre en biais l’empêcherait de se coucher.'}</p>` : ''}`;
    ou.querySelector('[data-essayer] span')!.textContent = this.essai ? 'Arrêter' : 'Essayer'; for (const q of ['essayer', 'poser']) (ou.querySelector(`[data-${q}]`) as HTMLButtonElement).disabled = !d.pieces.length;
  }

  // --- La feuille ---
  avancer(dt: number): void {
    if (!this.ouverte) return;
    this.mesurer();
    if (this.attend > 0 && !this.trait && (this.attend -= dt) <= 0) { this.juger(); this.ecrire(); }
    if (this.essai) this.suivreEssai(Math.min(dt, 0.05));
    const k = 1 - Math.exp(-dt * 11);
    if (Math.abs(this.va - this.a) + Math.abs(this.ve - this.e) > 1e-4) { this.a += (this.va - this.a) * k; this.e += (this.ve - this.e) * k; if (Math.abs(this.va - this.a) + Math.abs(this.ve - this.e) < 2e-3) { this.a = this.va; this.e = this.ve; } this.sale = true; }
    if (this.vise) { const v = this.vise; this.cu += (v.u - this.cu) * k; this.cv += (v.v - this.cv) * k; this.k += (v.k - this.k) * k; if (Math.abs(v.k - this.k) < 0.3 && Math.abs(v.u - this.cu) + Math.abs(v.v - this.cv) < 5e-4) { this.cu = v.u; this.cv = v.v; this.k = v.k; this.vise = null; } this.sale = true; }
    if (this.sale) { this.sale = false; this.peindre(); }
  }
  private peindre(): void {
    const { x, toile } = this, dpr = toile.width / Math.max(1, this.L), A = this.axes(), P = (p: P3) => this.point(p, A);
    x.setTransform(dpr, 0, 0, dpr, 0, 0); x.clearRect(0, 0, this.L, this.H); x.lineCap = x.lineJoin = 'round';
    this.quadriller(P);
    const t = this.essai?.t ?? new Tenue(this.d), { plis } = batir(t, this.essai ? undefined : (i) => t.noeuds[i].p);
    if (this.essai && this.avis?.ou) this.pierres(plis);
    this.facettes(plis, A);
    if (this.essai) return;
    // Les points où l'on peut s'accrocher.
    x.strokeStyle = '#f6f1e6'; x.lineWidth = 1; x.globalAlpha = 0.75; for (const p of this.d.noeuds) { const [X, Y] = P(p); x.beginPath(); x.arc(X, Y, 2.6, 0, 7); x.stroke(); } x.globalAlpha = 1;
    // La pièce qui céderait la première : une fente en travers.
    const f = this.avis?.faible, q = f != null && !this.avis!.tient ? this.d.pieces[f] : null;
    if (q && q.c === undefined) { const [a, b] = [P(this.d.noeuds[q.a]), P(this.d.noeuds[q.b])], [mx, my] = [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2], n = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, [ux, uy] = n > 4 ? [(b[0] - a[0]) / n, (b[1] - a[1]) / n] : [1, 0], w = 11, V = (l: number, t: number): [number, number] => [mx + ux * l - uy * t, my + uy * l + ux * t]; x.lineWidth = 1.4; for (const c of ['#0f1118', '#f6f1e6']) { x.strokeStyle = c; x.lineWidth = c === '#0f1118' ? 4 : 1.4; x.beginPath(); x.moveTo(...V(2, -w)); x.lineTo(...V(-3, -w / 3)); x.lineTo(...V(3, w / 3)); x.lineTo(...V(-2, w)); x.stroke(); } }
    const s = this.trait; if (!s) return;
    const [a, b] = [P(s.de), P(s.a)]; x.strokeStyle = '#f6f1e6'; x.lineWidth = 1.4; x.setLineDash([5, 4]); x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.stroke();
    if (this.deux && (s.de[2] || s.a[2]) && this.vue !== 'face') { const [c, e] = [P(this.miroir(s.de)), P(this.miroir(s.a))]; x.globalAlpha = 0.5; x.beginPath(); x.moveTo(c[0], c[1]); x.lineTo(e[0], e[1]); x.stroke(); x.globalAlpha = 1; }
    x.setLineDash([]); for (const c of [a, b]) { x.beginPath(); x.arc(c[0], c[1], 5, 0, 7); x.stroke(); }
    if (s.bouge) { const L = dist(s.de, s.a), m = this.outil as Etoffe, n = m in ETOFFES && m !== 'planche' ? Math.ceil(L / ETOFFES[m].long - 1e-6) : 1; x.font = '600 14px system-ui, sans-serif'; x.fillStyle = '#f6f1e6'; x.textAlign = 'center'; x.strokeStyle = '#0f1118'; x.lineWidth = 4; const T = `${dit(L)} m${n > 1 ? `, en ${n}` : ''}`, y = b[1] - 30 < 14 ? b[1] + 40 : b[1] - 30; x.strokeText(T, b[0], y); x.fillText(T, b[0], y); }
  }
  private quadriller(P: (p: P3) => [number, number, number]): void {
    const { x } = this, trait = (a: P3, b: P3, al: number) => { const [A, B] = [P(a), P(b)]; x.globalAlpha = al; x.beginPath(); x.moveTo(A[0], A[1]); x.lineTo(B[0], B[1]); x.stroke(); };
    x.strokeStyle = '#f6f1e6'; x.lineWidth = 1; const face = Math.min(1, Math.max(0, 1 - (Math.abs(this.a % Math.PI) + Math.abs(this.e)) * 4)), profil = Math.min(1, Math.max(0, 1 - (Math.abs(this.a - Math.PI / 2) + Math.abs(this.e)) * 4)), bas = Math.min(1, Math.abs(this.e) * 2.2);
    // Un carreau : dix centimètres ; un trait plus net tous les mètres.
    const pas = this.k > 90 ? 0.1 : 0.5, fort = (v: number) => (Math.abs(v - Math.round(v)) < 1e-6 ? 0.2 : 0.07), R = 6;
    const [u0, u1] = [this.cu - this.L / this.k, this.cu + this.L / this.k], v1 = this.cv + this.H / this.k;
    for (const [w, M] of [[face, (u: number, v: number): P3 => [u, v, 0]], [profil, (u: number, v: number): P3 => [0, v, -u]]] as const) if (w > 0.01) {
      for (let u = Math.ceil(Math.max(-R, u0) / pas) * pas; u <= Math.min(R, u1); u += pas) trait(M(u, 0), M(u, Math.min(v1, LIMITES.haut)), fort(u) * w); for (let v = 0; v <= Math.min(v1, LIMITES.haut); v += pas) trait(M(Math.max(-R, u0), v), M(Math.min(R, u1), v), (v < 1e-6 ? 0.6 : fort(v)) * w);
    }
    if (bas > 0.01) { const m = boite(this.d), n = Math.ceil(Math.max(1, ...m[0].map(Math.abs), ...m[1].map(Math.abs)) + 0.5), s = this.vue === 'dessus' ? pas : 0.5; for (let i = -n; i <= n + 1e-6; i += s) { trait([i, 0, -n], [i, 0, n], fort(i) * bas); trait([-n, 0, i], [n, 0, i], fort(i) * bas); } }
    x.globalAlpha = 1;
  }
  /** Le poids de l'essai : des pierres, plus grosses à mesure qu'il monte. */
  private pierres(p: Pliage): void {
    const { F, y } = this.essai!, o = this.avis!.ou!, r = Math.cbrt((F / 2600 / 3) * 0.75 / Math.PI) * 1.05;
    [[-0.9, 0, 0], [0.9, 0, 0.2], [0, 1.35, 0]].forEach(([a, b, c], q) => { const O: P3 = [o[0] + a * r, y + r * 0.8 + b * r, o[2] + c * r], S = (i: number, l: number): P3 => [O[0] + Math.cos(i * 1.2566 + l + q) * r * [0.55, 1, 0.95, 0.5][l], O[1] + r * [-0.8, -0.3, 0.35, 0.8][l], O[2] + Math.sin(i * 1.2566 + l + q) * r * [0.55, 1, 0.95, 0.5][l]]; p.tendre([0, 1, 2, 3].map((l) => [0, 1, 2, 3, 4].map((i) => S(i, l))), (i, k) => [0x918b80, 0x857f75, 0x9c968b][(i + k + q) % 3]); });
  }
  private facettes(p: Pliage, A: [P3, P3, P3]): void {
    const { x } = this, V = p.points.map((q) => this.point(q, A)), l = unite([-0.45, 0.75, 0.5]), L = [0, 1, 2].map((i) => A[0][i] * l[0] + A[1][i] * l[1] + A[2][i] * l[2]) as P3; x.lineWidth = 0.7;
    p.facettes.map((f) => ({ f, z: V[f.a][2] + V[f.b][2] + V[f.c][2] })).sort((a, b) => a.z - b.z).forEach(({ f }) => {
      const n = unite(croix(moins(p.points[f.b], p.points[f.a]), moins(p.points[f.c], p.points[f.a]))), k = n[0] * A[2][0] + n[1] * A[2][1] + n[2] * A[2][2] < 0 ? -1 : 1, jour = 0.5 + 0.7 * Math.max(0, k * (n[0] * L[0] + n[1] * L[1] + n[2] * L[2]));
      x.fillStyle = x.strokeStyle = `rgb(${[16, 8, 0].map((d) => Math.min(255, Math.round(((f.couleur >> d) & 255) * jour))).join()})`; const [a, b, c] = [V[f.a], V[f.b], V[f.c]]; x.beginPath(); x.moveTo(a[0], a[1]); x.lineTo(b[0], b[1]); x.lineTo(c[0], c[1]); x.closePath(); x.fill(); x.stroke();
    });
  }
}
