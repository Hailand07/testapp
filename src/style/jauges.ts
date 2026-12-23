import type { Indices } from '../marcheur/humain';
import type { Picto } from './pictos';

/**
 * L'état du corps, lisible d'un coup d'œil : la barre de vie, puis un rond par besoin, qui se vide. Mêmes ronds sombres et transparents que les boutons.
 * Autour de l'écran, ce que le corps ressent : le coup, le sang qui bat, le givre, la chaleur, les paupières lourdes.
 */
const BESOINS: [keyof Indices, Picto, string][] = [['eau', 'goutte', 'Eau'], ['faim', 'fruit', 'Faim'], ['sommeil', 'sommeil', 'Repos'], ['chaleur', 'thermo', 'Chaleur'], ['air', 'souffle', 'Souffle']];
const TOUR = 2 * Math.PI * 21;
/** En dessous, la jauge appelle ; en dessous de la seconde, elle presse. */
export const SEUILS = { bas: 0.4, presse: 0.2 } as const;
const etat = (x: number): string => (x < SEUILS.presse ? 'presse' : x < SEUILS.bas ? 'bas' : '');

/** Des éclats de givre pliés, serrés dans les coins et le long des bords. */
function givre(): string {
  const h = (i: number) => { const s = Math.sin(i * 78.2) * 43758.5; return s - Math.floor(s); };
  let s = '';
  for (let i = 0; i < 64; i++) {
    const bord = i % 4, t = (Math.floor(i / 4) + h(i)) / 16, coin = 1 + 1.4 * (2 * Math.abs(t - 0.5)) ** 3, e = (4 + 9 * h(i + 9)) * coin, l = 3 + 5 * h(i + 5), d = (h(i + 3) - 0.5) * 9;
    const P = (u: number, v: number) => (bord === 0 ? [u, v] : bord === 1 ? [u, 100 - v] : bord === 2 ? [v, u] : [100 - v, u]).map((x) => x.toFixed(1)).join(' ');
    const c = t * 100, a = P(c - l, -1), b = P(c + l, -1), m = P(c + d, e), n = P(c + d * 0.3, e * 0.35);
    s += `<path d="M${a}L${n}L${m}z" fill="#eaf4ff" opacity="${(0.3 + 0.3 * h(i + 1)).toFixed(2)}"/><path d="M${b}L${n}L${m}z" fill="#bcd4ea" opacity="${(0.28 + 0.3 * h(i + 2)).toFixed(2)}"/>`;
  }
  return `<svg viewBox="0 0 100 100" preserveAspectRatio="none">${s}</svg>`;
}

export class Jauges {
  private vie = 1; private traine = 1; private coup = 0; private t = 0;
  private lu = '';
  private readonly barre: HTMLElement; private readonly perdu: HTMLElement;
  private readonly ronds = new Map<string, { b: HTMLElement; arc: SVGElement }>();
  private readonly couches: Record<'coup' | 'pouls' | 'givre' | 'chaud' | 'haut' | 'bas', HTMLElement>;
  constructor(private ou: HTMLElement, effets: HTMLElement, picto: (n: Picto) => string) {
    ou.setAttribute('role', 'group'); ou.setAttribute('aria-label', 'Ton corps');
    ou.innerHTML = `<div id="j-vie" role="meter" aria-label="Vie" aria-valuemin="0" aria-valuemax="100">${picto('coeur')}<span><i></i><b></b></span></div><div id="j-besoins">${BESOINS.map(([c, p, n]) => `<div class="jauge" data-jauge="${c}" role="meter" aria-label="${n}" aria-valuemin="0" aria-valuemax="100">${picto(p)}<svg class="tour" viewBox="0 0 48 48" aria-hidden="true"><circle cx="24" cy="24" r="21"/><circle class="arc" cx="24" cy="24" r="21"/></svg></div>`).join('')}</div>`;
    this.perdu = ou.querySelector('#j-vie i')!; this.barre = ou.querySelector('#j-vie b')!;
    ou.querySelectorAll<HTMLElement>('.jauge').forEach((b) => this.ronds.set(b.dataset.jauge!, { b, arc: b.querySelector('.arc')! }));
    effets.innerHTML = `<div class="coup"></div><div class="pouls"></div><div class="givre">${givre()}</div><div class="chaud"></div><div class="paupiere haut"></div><div class="paupiere bas"></div>`;
    const q = (s: string) => effets.querySelector<HTMLElement>(s)!;
    this.couches = { coup: q('.coup'), pouls: q('.pouls'), givre: q('.givre'), chaud: q('.chaud'), haut: q('.haut'), bas: q('.bas') };
  }
  /** Plus de corps humain : tout s'efface. */
  fermer(): void {
    this.ou.hidden = true; this.vie = this.traine = 1; this.coup = 0; this.lu = '';
    for (const c of Object.values(this.couches)) c.style.display = 'none';
  }
  /** Un coup reçu : ce que la vie a perdu d'un seul coup (0 à 1). */
  frapper(force: number): void { this.coup = Math.max(this.coup, Math.min(1, 0.45 + force * 1.4)); }
  /** Rend ce que la vie vient de perdre brusquement, s'il y a eu un coup. */
  maj(dt: number, i: Indices, o: { souffle: number; dort: boolean; calme: boolean }): number {
    this.ou.hidden = false; this.t += dt;
    const perte = this.vie - i.vie, choc = perte > 0.04 ? perte : 0;
    if (choc) this.frapper(choc);
    this.vie = i.vie;
    // Ce qui vient d'être perdu reste un instant visible, puis s'en va.
    this.traine = i.vie >= this.traine ? i.vie : Math.max(i.vie, this.traine - dt * (this.coup > 0.3 ? 0 : 0.35));
    this.coup = Math.max(0, this.coup - dt / 1.1);
    const souffle = Math.min(i.air, o.souffle), v = { ...i, air: souffle }, r = (x: number) => Math.round(x * 100);
    const lu = JSON.stringify([r(i.vie), r(this.traine), ...BESOINS.map(([c]) => r(v[c])), i.sens]);
    if (lu !== this.lu) {
      this.lu = lu;
      this.barre.style.transform = `scaleX(${i.vie})`; this.perdu.style.transform = `scaleX(${this.traine})`;
      const j = this.barre.closest<HTMLElement>('#j-vie')!; j.dataset.etat = etat(i.vie); j.setAttribute('aria-valuenow', String(r(i.vie)));
      for (const [c] of BESOINS) {
        const { b, arc } = this.ronds.get(c)!, x = v[c];
        arc.style.strokeDasharray = `${(x * TOUR).toFixed(1)} 200`; b.dataset.etat = etat(x); b.setAttribute('aria-valuenow', String(r(x)));
        if (c === 'air') b.hidden = x > 0.98;
        if (c === 'chaleur') b.dataset.sens = i.sens < 0 ? 'froid' : i.sens > 0 ? 'chaud' : '';
      }
    }
    // --- Ce que l'on ressent ---
    const voir = (c: keyof Jauges['couches'], a: number) => { const s = this.couches[c].style, x = Math.round(Math.min(1, Math.max(0, a)) * 50) / 50, d = x ? 'block' : 'none'; if (s.display !== d) s.display = d; if (s.opacity !== String(x)) s.opacity = String(x); };
    const mal = Math.max(0, (0.45 - i.vie) / 0.45), bat = o.calme ? 0.7 : 0.55 + 0.45 * Math.max(0, Math.sin(this.t * (5.5 + 3 * mal))) ** 3;
    voir('coup', this.coup); voir('pouls', i.vie > 0 ? mal * bat * 0.9 : 0);
    voir('givre', i.sens < 0 ? (0.92 - i.chaleur) * 1.6 : 0); voir('chaud', i.sens > 0 ? (0.92 - i.chaleur) * 1.5 : 0);
    // Les paupières tombent, puis se rouvrent d'un coup ; de plus en plus souvent.
    const las = o.dort ? 0 : Math.max(0, (0.5 - i.sommeil) / 0.5), f = (this.t / (9 - 5 * las)) % 1, clos = las && !o.calme ? Math.sin(Math.PI * Math.min(1, f / 0.3)) ** 2 : 0;
    const y = las * 0.45 + clos * (0.3 + 0.25 * las);
    voir('haut', las ? 1 : 0); voir('bas', las ? 1 : 0);
    if (las) { this.couches.haut.style.transform = `translateY(${(-100 + 100 * y).toFixed(1)}%)`; this.couches.bas.style.transform = `translateY(${(100 - 100 * y).toFixed(1)}%)`; }
    return choc;
  }
}
