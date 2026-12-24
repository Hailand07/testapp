import type { Fiche } from '../marcheur/fiches';
import type { Picto } from './pictos';
import type { Pliage } from './pliage';
import { image, vignette } from './vignette';

/** Le sac ouvert. Il ne sait rien des règles : on lui dit quoi montrer, il rend ce que l'on a touché. */
export interface Case { cle: string; nom: string; plis: () => Pliage; n?: number; /** Ce qui l'identifie dans la page. */ attr: string; choisi?: boolean; tenu?: boolean; /** Ce qui lui reste de vie (0 à 1). */ etat?: number }
export interface Vitrine {
  genres: { cle: string; picto: Picto; nom: string }[]; genre: string;
  cases: Case[]; vides: number;
  fiche: (Fiche & { cle: string; plis: () => Pliage; /** Une chose qui vit : on la redessine à chaque image. */ vif?: () => Pliage; liste?: [string, string][] }) | null;
  phrase: string; /** La fiche passe avant la grille : elle a plus à dire, et plus à faire. */ ample?: boolean;
  faire: { quoi: string; picto: Picto; nom: string; fait?: boolean }[];
  idees: { nom: string; cle: string; plis: () => Pliage }[];
  rapides: (Case | null)[];
  charge: { part: number; dit: string };
}
const sur = (s: string) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');
const barre = (v: number) => `<b class="p" style="transform:scaleX(${Math.max(0, Math.min(1, v)).toFixed(3)})"></b>`;
export const dessinCase = (c: Case): string => `<img alt="" src="${image(c.cle, c.plis)}">${c.n && c.n > 1 ? `<small aria-hidden="true">${c.n}</small>` : ''}`;

export class Inventaire {
  private lu = ''; private sans = ''; private grand: { cle: string; plis: Pliage } | null = null; private tour = 0.6; private leve = 0.5; private tenu = -1; private repos = 0; private toile: HTMLCanvasElement | null = null; private vif: (() => Pliage) | null = null;
  constructor(private ou: HTMLElement, private picto: (n: Picto) => string, private touche: (quoi: 'genre' | 'sorte' | 'outil' | 'faire' | 'idee' | 'rapide' | 'garde' | 'verser', cle: string) => void) {
    ou.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLElement>('button'); if (!b) return;
      for (const [d, q] of [['genre', 'genre'], ['sorte', 'sorte'], ['garde', 'garde'], ['outil', 'outil'], ['user', 'faire'], ['idee', 'idee'], ['rapide', 'rapide'], ['verser', 'verser']] as const) if (b.dataset[d] !== undefined) return this.touche(q, b.dataset[d]!);
    });
  }
  get ouvert(): boolean { return !this.ou.hidden; }
  oublier(): void { this.lu = ''; }
  montrer(v: Vitrine): void {
    this.vif = v.fiche?.vif ?? null;
    // Seules des jauges ont bougé (un four qui chauffe) : on ne refait pas la page sous le doigt.
    const lu = JSON.stringify(v), sans = JSON.stringify({ ...v, fiche: v.fiche && { ...v.fiche, jauges: v.fiche.jauges.map((j) => j.nom) } }); if (lu === this.lu) return;
    const pareil = this.lu !== '' && sans === this.sans; this.lu = lu; this.sans = sans;
    if (pareil && v.fiche) { const l = this.ou.querySelectorAll('.jauges > div'); v.fiche.jauges.forEach((j, i) => { if (!l[i]) return; l[i].querySelector<HTMLElement>('i b')!.style.transform = `scaleX(${Math.max(0, Math.min(1, j.v)).toFixed(3)})`; l[i].lastElementChild!.textContent = j.dit ?? ''; }); return; }
    const { ou, picto } = this, defile = ou.querySelector('.grille')?.scrollTop ?? 0, foyer = document.activeElement instanceof HTMLElement && ou.contains(document.activeElement) ? [...document.activeElement.attributes].find((a) => a.name.startsWith('data-')) : null;
    const casier = (c: Case) => `<button type="button" class="case" ${c.attr} aria-pressed="${!!c.choisi}" aria-label="${sur(c.nom)}" title="${sur(c.nom)}"${c.tenu ? ' data-tenu' : ''}>${dessinCase(c)}${c.etat === undefined ? '' : `<span class="etat"${c.etat < 0.3 ? ' data-bas' : ''}>${barre(c.etat)}</span>`}</button>`;
    const f = v.fiche; ou.toggleAttribute('data-ample', !!v.ample);
    ou.innerHTML = `<div class="genres" role="group" aria-label="Ce que l’on montre">${v.genres.map((g) => `<button type="button" data-genre="${g.cle}" aria-pressed="${g.cle === v.genre}" aria-label="${g.nom}" title="${g.nom}">${picto(g.picto)}</button>`).join('')}</div>`
      + `<div class="grille" role="group" aria-label="Contenu">${v.cases.map(casier).join('')}${'<div class="case" aria-hidden="true"></div>'.repeat(Math.max(0, v.vides))}</div>`
      + `<div class="fiche"><div class="dit">${f ? `<h2>${sur(f.titre)}</h2>${f.texte ? `<p>${sur(f.texte)}</p>` : ''}${v.ample && v.phrase ? `<output>${sur(v.phrase)}</output>` : ''}<div class="jauges">${f.jauges.map((j) => `<div><span>${j.nom}</span><i>${barre(j.v)}</i><span>${j.dit ?? ''}</span></div>`).join('')}</div>` : ''}${f?.liste ? `<dl>${f.liste.map(([a, b]) => `<dt>${sur(a)}</dt><dd>${sur(b)}</dd>`).join('')}</dl>` : ''}${v.phrase && !(v.ample && f) ? `<output>${sur(v.phrase)}</output>` : ''}`
      + (v.idees.length ? `<div class="idees"><span>Avec ce que tu as :</span>${v.idees.map((i) => `<button type="button" data-idee="${i.cle}" aria-label="${sur(i.nom)}" title="${sur(i.nom)}"><img alt="" src="${image(`idee/${i.nom}`, i.plis)}"></button>`).join('')}</div>` : '')
      + `</div>${v.faire.length ? `<div class="faire">${v.faire.map((b) => `<button type="button" data-user="${b.quoi}"${b.fait ? ' data-fait' : ''} aria-label="${sur(b.nom)}">${picto(b.picto)}<span>${sur(b.nom)}</span></button>`).join('')}</div>` : ''}</div>`
      + `<div class="vue">${f ? '<canvas width="420" height="420" aria-hidden="true"></canvas>' : ''}</div>`
      + `<div class="bas">${v.rapides.map((c, i) => (c ? casier({ ...c, attr: `data-rapide="${i}"`, etat: undefined }) : `<button type="button" class="case" data-rapide="${i}" aria-label="Place ${i + 1}, vide" title="Choisis une chose, puis touche cette place"></button>`)).join('')}<div class="poids" role="meter" aria-label="Charge" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(v.charge.part * 100)}"${v.charge.part > 0.85 ? ' data-plein' : ''}><span>${sur(v.charge.dit)}</span><i><b style="transform:scaleX(${v.charge.part.toFixed(3)})"></b></i></div></div>`;
    ou.querySelector('.grille')!.scrollTop = defile;
    if (foyer) ou.querySelector<HTMLElement>(`[${foyer.name}="${CSS.escape(foyer.value)}"]`)?.focus({ preventScroll: true });
    if (!f) { this.grand = null; this.toile = null; return; }
    if (this.grand?.cle !== f.cle) { this.grand = { cle: f.cle, plis: f.plis() }; this.tour = 0.6; this.leve = 0.5; this.repos = 0; }
    const t = this.toile = ou.querySelector('canvas')!; let [x, y] = [0, 0];
    t.onpointerdown = (e) => { this.tenu = e.pointerId; t.setPointerCapture(e.pointerId); [x, y] = [e.clientX, e.clientY]; };
    t.onpointermove = (e) => { if (e.pointerId !== this.tenu) return; this.tour += (e.clientX - x) * 0.012; this.leve = Math.max(-0.4, Math.min(1.4, this.leve + (e.clientY - y) * 0.01)); [x, y] = [e.clientX, e.clientY]; this.repos = 1.2; vignette(this.grand!.plis, t, this.tour, this.leve); };
    t.onpointerup = t.onpointercancel = () => { this.tenu = -1; };
    vignette(this.grand.plis, t, this.tour, this.leve);
  }
  /** La chose tourne doucement, sauf quand on la tient. */
  avancer(dt: number, calme: boolean): void {
    if (!this.toile || !this.grand || !this.ouvert) return;
    if (this.vif) { this.grand.plis = this.vif(); if ((this.repos -= dt) <= 0 && this.tenu < 0 && !calme) this.tour += dt * 0.2; vignette(this.grand.plis, this.toile, this.tour, this.leve); return; }
    if (this.tenu >= 0 || calme) return;
    if ((this.repos -= dt) > 0) return;
    this.tour += dt * 0.45; vignette(this.grand.plis, this.toile, this.tour, this.leve);
  }
}
