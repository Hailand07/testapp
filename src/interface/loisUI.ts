import type * as THREE from 'three';
import { compilerLibre, creerLoi, equationDe, EXEMPLES_LIBRES, MODELES, sauverLois, type Loi, type Portee, type SorteLoi } from '../lois/lois';
import type { Laboratoire } from '../visualisation/laboratoire';

/**
 * Le panneau « Lois » (étape 5) : chaque loi est une carte.
 *  - On l'ajoute (pesanteur, frottement, vent, attraction, loi écrite), on la pose sur l'univers, une bulle ou une forme.
 *  - Son équation est écrite en grand, avec ses valeurs ; les curseurs et les réglages célèbres (Lune, glace…) la changent.
 *  - Univers parallèle : un double du Marcheur et des billes, où seule la pesanteur change.
 *  - Lancer une bille (touche K) pour voir les lois agir.
 */

export interface OptionsLois {
  stockage: Pick<Storage, 'setItem'> | null;
  /** Où poser une nouvelle bulle (au pied du Marcheur en marchant, au centre de la vue sinon). */
  ouPoser: () => THREE.Vector3;
  formes: () => { id: string; nom: string; type: string }[];
  formeChoisie: () => string | null;
  surChangementFormes: (f: () => void) => void;
  lancer: () => void;
  scene: THREE.Object3D;
}

const PARALLELES = [
  { nom: 'Aucun', g: null },
  { nom: 'Lune', g: 1.62 },
  { nom: 'Mars', g: 3.71 },
  { nom: 'Jupiter', g: 24.79 },
  { nom: 'Sans pesanteur', g: 0 },
] as const;

const NOMS_PORTEE: Record<Portee['type'], string> = { univers: 'Partout', zone: 'Bulle', forme: 'Forme' };

const n2 = (x: number, pas: number) => {
  const d = pas >= 1 ? 0 : pas >= 0.1 ? 1 : 2;
  return x.toFixed(d).replace('.', ',');
};
const echapper = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function brancherLois(labo: Laboratoire, o: OptionsLois): { ouvert: boolean; basculer(v?: boolean): void; rafraichir(): void } {
  const $ = (id: string) => document.getElementById(id) as HTMLElement;
  const liste = $('lois-liste');
  const bouton = $('b-lois');
  const recueil = labo.recueil;
  const etat = { ouvert: false };

  const sauver = () => sauverLois(recueil.lois, o.stockage);

  const basculer = (v = !etat.ouvert) => {
    etat.ouvert = v;
    document.body.classList.toggle('lois-ouvertes', v);
    bouton.setAttribute('aria-pressed', String(v));
  };
  bouton.addEventListener('click', () => basculer());
  $('lois-fermer').addEventListener('click', () => basculer(false));

  // --- Ajouter une loi ---
  $('lois-ajout').addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-sorte]');
    if (!b) return;
    const sorte = b.dataset.sorte as SorteLoi;
    const m = MODELES[sorte];
    let portee: Portee;
    const forme = o.formeChoisie() ?? o.formes().find((f) => f.type === 'sphere')?.id ?? o.formes()[0]?.id;
    if (m.portees[0] === 'forme' && forme) portee = { type: 'forme', forme };
    else portee = porteeDe(m.portees[0] === 'forme' ? 'zone' : m.portees[0]);
    const loi = creerLoi(sorte, portee);
    recueil.lois.unshift(loi);
    sauver();
    dessiner();
  });

  const porteeDe = (type: Portee['type'], loi?: Loi): Portee => {
    if (type === 'univers') return { type: 'univers' };
    if (type === 'forme') {
      const f = o.formeChoisie() ?? o.formes()[0]?.id;
      return f ? { type: 'forme', forme: f } : porteeDe('zone');
    }
    const p = o.ouPoser();
    const r = loi?.portee.type === 'zone' ? loi.portee.rayon : 4;
    return { type: 'zone', centre: [Math.round(p.x * 10) / 10, Math.round(p.y * 10) / 10, Math.round(p.z * 10) / 10], rayon: r };
  };

  // --- Les cartes ---
  const carte = (l: Loi): string => {
    const m = MODELES[l.sorte];
    const portees = m.portees
      .map((t) => `<button data-act="portee" data-portee="${t}" aria-pressed="${l.portee.type === t}" ${t === 'forme' && !o.formes().length ? 'disabled' : ''}>${NOMS_PORTEE[t]}</button>`)
      .join('');
    const reperes = (m.reperes ?? [])
      .map((r) => `<button data-act="repere" data-valeurs='${JSON.stringify(r.valeurs)}'>${r.nom}</button>`)
      .join('');
    const curseurs = m.parametres
      .map(
        (q) => `<label><span>${q.nom} <output data-sortie="${q.cle}">${n2(l.valeurs[q.cle], q.pas)} ${q.unite}</output></span>
        <input type="range" data-param="${q.cle}" min="${q.min}" max="${q.max}" step="${q.pas}" value="${l.valeurs[q.cle]}" aria-label="${q.nom} (${q.symbole})"></label>`,
      )
      .join('');
    let lieu = '';
    if (l.portee.type === 'zone') {
      const [x, y, z] = l.portee.centre;
      const champ = (cle: string, nom: string, v: number) =>
        `<label class="champ"><span>${nom}</span><input type="number" data-zone="${cle}" value="${v}" step="0.5" inputmode="decimal"><i>m</i></label>`;
      lieu = `<div class="grille quatre">${champ('x', 'x', x)}${champ('y', 'y', y)}${champ('z', 'z', z)}${champ('rayon', 'Rayon', l.portee.rayon)}</div>
        <button data-act="ici" class="mini-large">Poser la bulle ici</button>`;
    } else if (l.portee.type === 'forme') {
      const id = l.portee.forme;
      const options = o.formes().map((f) => `<option value="${f.id}" ${f.id === id ? 'selected' : ''}>${echapper(f.nom)}</option>`).join('');
      lieu = `<label><span>Sur la forme</span><select data-act="forme" aria-label="Forme qui porte la loi">${options || '<option>Aucune forme</option>'}</select></label>`;
    }
    let libre = '';
    if (l.sorte === 'libre' && l.formules) {
      const f = l.formules;
      const ligne = (k: 'ax' | 'ay' | 'az', nom: string) =>
        `<label class="formule"><span>${nom} =</span><input class="equation" data-formule="${k}" value="${echapper(f[k])}" spellcheck="false" autocomplete="off" aria-label="Accélération ${nom}"></label>`;
      libre = `${ligne('ax', 'aₓ')}${ligne('ay', 'aᵧ')}${ligne('az', 'a_z')}
        <p class="message" data-message></p>
        <div class="exemples">${EXEMPLES_LIBRES.map((e, i) => `<button data-act="exemple" data-i="${i}">${e.nom}</button>`).join('')}</div>`;
    }
    return `<article class="carte-loi${l.active ? '' : ' eteinte'}" data-id="${l.id}">
      <div class="ligne-titre"><b>${m.nom}</b>
        <button data-act="active" class="mini" aria-pressed="${l.active}" title="Allumer ou éteindre cette loi">${l.active ? 'Active' : 'Éteinte'}</button>
        <button data-act="retirer" class="mini danger" title="Retirer cette loi" aria-label="Retirer la loi ${m.nom}">Retirer</button></div>
      <p class="eq" data-eq>${echapper(equationDe(l))}</p>
      <p class="desc">${m.description}</p>
      <div class="portees" role="group" aria-label="Où s'applique la loi">${portees}</div>
      ${reperes ? `<div class="exemples">${reperes}</div>` : ''}
      ${curseurs}${libre}${lieu}
    </article>`;
  };

  const dessiner = () => {
    liste.innerHTML = recueil.lois.length
      ? recueil.lois.map(carte).join('')
      : '<p class="vide">Aucune loi posée : le monde suit la Terre (g = 9,81 m/s², μ = 0,6). Ajoutes-en une.</p>';
    for (const el of liste.querySelectorAll<HTMLElement>('.carte-loi')) verifierLibre(el);
  };

  const loiDe = (el: HTMLElement): { loi: Loi; carte: HTMLElement } | null => {
    const c = el.closest<HTMLElement>('.carte-loi');
    const loi = c && recueil.lois.find((l) => l.id === c.dataset.id);
    return loi && c ? { loi, carte: c } : null;
  };

  const majEquation = (loi: Loi, c: HTMLElement) => {
    (c.querySelector('[data-eq]') as HTMLElement).textContent = equationDe(loi);
  };

  const verifierLibre = (c: HTMLElement) => {
    const loi = recueil.lois.find((l) => l.id === c.dataset.id);
    if (!loi?.formules) return;
    const r = compilerLibre(loi.formules);
    c.querySelectorAll<HTMLInputElement>('[data-formule]').forEach((i) => i.classList.toggle('faux', !r.ok && i.dataset.formule === r.composante));
    const msg = c.querySelector('[data-message]');
    if (msg) msg.textContent = r.ok ? '' : r.message;
  };

  liste.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-act]');
    if (!b) return;
    const t = loiDe(b);
    if (!t) return;
    const { loi } = t;
    switch (b.dataset.act) {
      case 'active':
        loi.active = !loi.active;
        break;
      case 'retirer':
        recueil.lois = recueil.lois.filter((l) => l !== loi);
        break;
      case 'portee':
        loi.portee = porteeDe(b.dataset.portee as Portee['type'], loi);
        break;
      case 'repere':
        Object.assign(loi.valeurs, JSON.parse(b.dataset.valeurs ?? '{}'));
        break;
      case 'ici':
        loi.portee = porteeDe('zone', loi);
        break;
      case 'exemple':
        loi.formules = { ...EXEMPLES_LIBRES[Number(b.dataset.i)].formules };
        break;
      default:
        return;
    }
    sauver();
    dessiner();
  });

  liste.addEventListener('input', (e) => {
    const el = e.target as HTMLInputElement;
    const t = loiDe(el);
    if (!t) return;
    const { loi, carte: c } = t;
    if (el.dataset.param) {
      const q = MODELES[loi.sorte].parametres.find((p) => p.cle === el.dataset.param)!;
      loi.valeurs[q.cle] = Number(el.value);
      const sortie = c.querySelector(`[data-sortie="${q.cle}"]`);
      if (sortie) sortie.textContent = `${n2(loi.valeurs[q.cle], q.pas)} ${q.unite}`;
    } else if (el.dataset.formule && loi.formules) {
      loi.formules[el.dataset.formule as 'ax' | 'ay' | 'az'] = el.value.slice(0, 200);
      verifierLibre(c);
    } else return;
    majEquation(loi, c);
    sauver();
  });

  liste.addEventListener('change', (e) => {
    const el = e.target as HTMLInputElement | HTMLSelectElement;
    const t = loiDe(el);
    if (!t) return;
    const { loi } = t;
    if (el instanceof HTMLSelectElement && loi.portee.type === 'forme') {
      loi.portee = { type: 'forme', forme: el.value };
    } else if (el instanceof HTMLInputElement && el.dataset.zone && loi.portee.type === 'zone') {
      const v = Number(el.value.replace(',', '.'));
      if (!Number.isFinite(v)) return;
      const k = el.dataset.zone;
      if (k === 'rayon') loi.portee.rayon = Math.min(60, Math.max(0.5, v));
      else loi.portee.centre[{ x: 0, y: 1, z: 2 }[k as 'x' | 'y' | 'z']] = Math.min(500, Math.max(-500, v));
    } else return;
    sauver();
    dessiner();
  });

  // --- Univers parallèle ---
  const boiteParallele = $('lois-parallele');
  boiteParallele.innerHTML = PARALLELES.map((p, i) => `<button data-i="${i}" aria-pressed="${p.g === null}">${p.nom}</button>`).join('');
  boiteParallele.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-i]');
    if (!b) return;
    const p = PARALLELES[Number(b.dataset.i)];
    boiteParallele.querySelectorAll('button').forEach((x) => x.setAttribute('aria-pressed', String(x === b)));
    labo.ouvrirParallele(p.g === null ? null : { g: p.g }, `${p.nom} · g = ${p.g === null ? '' : n2(p.g, 0.01)} m/s²`, o.scene);
    $('lois-parallele-aide').textContent =
      p.g === null
        ? 'Ouvre un univers où seule la pesanteur change : un double du Marcheur et des billes y vit la même chose, en traits atténués (les bulles gardent leurs lois).'
        : `Le double atténué vit dans un monde où g = ${n2(p.g, 0.01)} m/s². Saute, lance une bille : compare. Les bulles gardent leurs lois.`;
  });

  // --- Billes ---
  $('lancer-bille').addEventListener('click', () => o.lancer());
  $('b-bille').addEventListener('click', () => o.lancer());
  $('effacer-billes').addEventListener('click', () => labo.effacerBilles());
  addEventListener('keydown', (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement || e.target instanceof HTMLSelectElement) return;
    if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;
    if (e.code === 'KeyK') o.lancer();
  });

  o.surChangementFormes(() => {
    // Une forme qui porte une loi a disparu : la loi revient sur une bulle à sa place.
    const ids = new Set(o.formes().map((f) => f.id));
    let change = false;
    for (const l of recueil.lois) {
      if (l.portee.type === 'forme' && !ids.has(l.portee.forme)) {
        l.portee = porteeDe('zone', l);
        change = true;
      }
    }
    if (change) sauver();
    if (!liste.contains(document.activeElement)) dessiner();
  });

  dessiner();
  return {
    get ouvert() {
      return etat.ouvert;
    },
    basculer,
    rafraichir: dessiner,
  };
}
