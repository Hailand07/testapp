import type { Atelier, Mode } from '../atelier/atelier';
import { DEFINITIONS, TYPES, estStructure, penteForme, sceneExemple, type Forme, type TypeForme } from '../monde/formes';
import { CLES_MATERIAUX, MATERIAUX, type CleMateriau } from '../batir/treillis';
import { echantillonner, penteMaxSurface } from '../monde/surface';
import { DEG, angleLimite, peutGravir } from '../physique/pente';

/**
 * Interface de l'Atelier : barre des formes, barre d'outils, inspecteur, gestion de la scène,
 * raccourcis clavier et ligne de la loi des pentes.
 */

const MU = 0.6; // semelle sur béton : frottement de référence du Marcheur

// Petites icônes en fil de fer (trait = couleur du texte).
const ICONES: Record<TypeForme, string> = {
  cube: '<path d="M6 9l8-4 8 4v10l-8 4-8-4z M6 9l8 4 8-4 M14 13v10"/>',
  pyramide: '<path d="M14 4L4 20l10 4 10-4z M14 4v20"/>',
  sphere: '<circle cx="14" cy="14" r="9"/><ellipse cx="14" cy="14" rx="9" ry="3.5"/><ellipse cx="14" cy="14" rx="3.5" ry="9"/>',
  cylindre: '<ellipse cx="14" cy="7" rx="7" ry="2.6"/><path d="M7 7v14 M21 7v14"/><path d="M7 21a7 2.6 0 0 0 14 0"/>',
  cone: '<path d="M14 4L7 21 M14 4l7 17"/><ellipse cx="14" cy="21" rx="7" ry="2.6"/>',
  rampe: '<path d="M4 21h20V9z M4 21l4 2h20l-4-2 M24 9l4 2v12"/>',
  escalier: '<path d="M4 22h20V6h-5v4h-5v4H9v4H4z"/>',
  trou: '<path d="M4 12l10-5 10 5-10 5z"/><path d="M8 12l6 3 6-3 M8 12v4l6 3 6-3v-4" opacity=".6"/>',
  surface: '<path d="M3 17c4-7 7 3 11-3s7 2 11-4 M3 21c4-7 7 3 11-3s7 2 11-4"/><path d="M3 17v4 M25 10v5" opacity=".6"/>',
  pont: '<path d="M2 19h24 M3 19l3-7h16l3 7 M6 12l3 7 3-7 3 7 3-7 3 7 3-7"/>',
  tour: '<path d="M8 25L12 4h4l4 21z M9.6 18h8.8 M11 11h6 M8 25l10.4-7 M20 25l-10.4-7 M9.6 18l7.4-7 M18.4 18l-7.4-7"/>',
  charpente: '<path d="M2 20L14 8l12 12z M8 14v6 M14 8v12 M20 14v6 M8 14l6 6 M20 14l-6 6"/>',
};

const EXEMPLES: [string, string][] = [
  ['Vagues', 'sin(x) * cos(z)'],
  ['Colline', '3 * exp(-(x^2 + z^2) / 10)'],
  ['Cuvette', '0,06 * (x^2 + z^2)'],
  ['Ondes', '0,6 * sin(sqrt(x^2 + z^2) * 1,5)'],
  ['Pente douce', '0,3 * x'],
  ['Selle', '0,04 * (x^2 - z^2)'],
];

const fmt = (v: number, max = 2) => v.toLocaleString('fr-FR', { maximumFractionDigits: max });
const echapper = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);

export function brancherAtelierUI(atelier: Atelier, pointAjout: () => { x: number; z: number }): void {
  const $ = <T extends HTMLElement>(id: string) => document.getElementById(id) as T;

  // --- Barre des formes ---
  const barre = $('formes');
  barre.innerHTML = TYPES.map(
    (t) => `<button data-ajout="${t}" title="${DEFINITIONS[t].nom} — ${DEFINITIONS[t].description}">
      <svg viewBox="0 0 28 28" aria-hidden="true">${ICONES[t]}</svg><span>${DEFINITIONS[t].nom}</span></button>`,
  ).join('');
  barre.addEventListener('click', (e) => {
    const b = (e.target as HTMLElement).closest<HTMLButtonElement>('[data-ajout]');
    if (!b) return;
    const p = pointAjout();
    atelier.ajouter(b.dataset.ajout as TypeForme, p.x, p.z);
  });

  // --- Barre d'outils ---
  const modes = [...document.querySelectorAll<HTMLButtonElement>('[data-mode]')];
  for (const b of modes) b.addEventListener('click', () => atelier.changerMode(b.dataset.mode as Mode));
  $('annuler').addEventListener('click', () => atelier.annuler());
  $('retablir').addEventListener('click', () => atelier.retablir());

  // --- Scène : copier, coller, exemple, tout effacer ---
  const dialogue = $<HTMLDialogElement>('dialogue-scene');
  const zone = $<HTMLTextAreaElement>('texte-scene');
  const avis = $('avis-scene');
  $('copier').addEventListener('click', async () => {
    const texte = atelier.exporter();
    try {
      await navigator.clipboard.writeText(texte);
      flash($('copier'), 'Copiée');
    } catch {
      // Presse-papiers refusé : on montre le texte à copier à la main.
      ouvrirDialogue('copie', texte);
    }
  });
  $('coller').addEventListener('click', () => ouvrirDialogue('collage', ''));
  $('exemple').addEventListener('click', () => atelier.remplacerScene(sceneExemple()));
  let confirmation = 0;
  $('effacer').addEventListener('click', () => {
    const b = $('effacer');
    if (!confirmation) {
      b.textContent = 'Confirmer ?';
      b.classList.add('danger');
      confirmation = window.setTimeout(() => {
        b.textContent = 'Effacer';
        b.classList.remove('danger');
        confirmation = 0;
      }, 3000);
      return;
    }
    clearTimeout(confirmation);
    confirmation = 0;
    b.textContent = 'Effacer';
    b.classList.remove('danger');
    atelier.remplacerScene({ version: 1, formes: [] });
  });

  function ouvrirDialogue(type: 'copie' | 'collage', texte: string) {
    dialogue.dataset.type = type;
    $('titre-scene').textContent = type === 'copie' ? 'Copie cette scène' : 'Colle une scène';
    $('importer').hidden = type === 'copie';
    zone.value = texte;
    zone.readOnly = type === 'copie';
    avis.textContent = '';
    dialogue.showModal();
    zone.focus();
    if (type === 'copie') zone.select();
  }
  $('fermer-scene').addEventListener('click', () => dialogue.close());
  $('importer').addEventListener('click', () => {
    try {
      const donnees = JSON.parse(zone.value);
      atelier.remplacerScene(donnees);
      const n = atelier.formes.length;
      if (n === 0 && Array.isArray(donnees?.formes) && donnees.formes.length) {
        avis.textContent = 'Aucune forme reconnue dans ce texte.';
        return;
      }
      dialogue.close();
    } catch {
      avis.textContent = 'Ce texte n’est pas une scène AXIOME (format JSON attendu).';
    }
  });

  // --- Inspecteur ---
  const inspecteur = $('inspecteur');
  const vide = $('inspecteur-vide');
  const corps = $('inspecteur-corps');
  let idAffiche: string | null = null;

  const champ = (id: string, nom: string, valeur: number, unite: string, pas: number, min?: number, max?: number) =>
    `<label class="champ"><span>${nom}</span><input id="${id}" type="number" inputmode="decimal" step="${pas}"
      ${min !== undefined ? `min="${min}"` : ''} ${max !== undefined ? `max="${max}"` : ''} value="${valeur}"><i>${unite}</i></label>`;

  function construireInspecteur(f: Forme) {
    const def = DEFINITIONS[f.type];
    const xyz = ['X', 'Y', 'Z'];
    const rot = def.tourne ? [0, 1, 2] : [1];
    corps.innerHTML = `
      <div class="ligne-titre"><input id="i-nom" class="nom" value="${echapper(f.nom)}" maxlength="40" aria-label="Nom de la forme">
        <span class="type">${def.nom}</span></div>
      ${f.type === 'surface' ? `
        <div class="groupe"><p class="sous">Équation : y =</p>
          <input id="i-equation" class="equation" value="${echapper(f.equation ?? '')}" spellcheck="false" aria-label="Équation de la surface, y en fonction de x et z">
          <div class="exemples">${EXEMPLES.map(([n, e]) => `<button data-equation="${echapper(e)}">${n}</button>`).join('')}</div>
          <p id="i-message" class="message" role="status"></p></div>` : ''}
      <div class="groupe"><p class="sous">Dimensions</p><div class="grille">
        ${def.dimensions.map((d) => champ(`i-d-${d.cle}`, d.nom, f.dims[d.cle], d.unite, d.pas, d.min, d.max)).join('')}
      </div></div>
      ${estStructure(f.type) ? `
        <div class="groupe"><p class="sous">Matériau des barres</p>
          <select id="i-materiau" aria-label="Matériau des barres">${CLES_MATERIAUX.map((m) => `<option value="${m}" ${f.materiau === m ? 'selected' : ''}>${MATERIAUX[m].nom}</option>`).join('')}</select></div>
        <div class="groupe"><p class="sous">Efforts</p><div id="i-structure" class="structure" role="status"></div>
          <div class="actions"><button id="i-couper" aria-pressed="false" title="Toucher une barre pour la retirer">Couper une barre</button><button id="i-reparer">Réparer</button></div></div>` : ''}
      <div class="groupe"><p class="sous">Position (base)</p><div class="grille trois">
        ${[0, 1, 2].filter((i) => f.type !== 'trou' || i !== 1).map((i) => champ(`i-p-${i}`, xyz[i], f.position[i], 'm', 0.1)).join('')}
      </div></div>
      <div class="groupe"><p class="sous">Rotation</p><div class="grille trois">
        ${rot.map((i) => champ(`i-r-${i}`, xyz[i], f.rotation[i], '°', 5)).join('')}
      </div></div>
      <p id="i-pente" class="pente"></p>
      <div class="actions"><button id="i-dupliquer">Dupliquer</button><button id="i-supprimer" class="danger">Supprimer</button></div>`;

    const lire = (id: string) => Number(($(id) as HTMLInputElement).value.replace(',', '.'));
    corps.querySelectorAll<HTMLInputElement>('input[type=number]').forEach((el) =>
      el.addEventListener('change', () => {
        const actuelle = atelier.selectionnee;
        if (!actuelle || !Number.isFinite(lire(el.id))) return;
        const [, sorte, cle] = el.id.split('-');
        if (sorte === 'd') atelier.modifier(actuelle.id, { dims: { [cle]: lire(el.id) } });
        if (sorte === 'p') {
          const p = [...actuelle.position] as [number, number, number];
          p[Number(cle)] = lire(el.id);
          atelier.modifier(actuelle.id, { position: p });
        }
        if (sorte === 'r') {
          const r = [...actuelle.rotation] as [number, number, number];
          r[Number(cle)] = lire(el.id);
          atelier.modifier(actuelle.id, { rotation: r });
        }
      }),
    );
    $('i-nom').addEventListener('change', (e) => {
      const v = (e.target as HTMLInputElement).value.trim();
      if (v && atelier.selectionnee) atelier.modifier(atelier.selectionnee.id, { nom: v });
    });
    const eq = document.getElementById('i-equation') as HTMLInputElement | null;
    if (eq) {
      // L'équation est vérifiée à chaque frappe ; la surface n'est reconstruite qu'une fois la formule valide.
      let attente = 0;
      eq.addEventListener('input', () => {
        clearTimeout(attente);
        const r = echantillonner(eq.value, 10, 6);
        eq.classList.toggle('faux', !r.ok);
        $('i-message').textContent = r.ok ? '' : r.message;
        if (r.ok) attente = window.setTimeout(() => atelier.selectionnee && atelier.modifier(atelier.selectionnee.id, { equation: eq.value }), 350);
      });
      corps.querySelectorAll<HTMLButtonElement>('[data-equation]').forEach((b) =>
        b.addEventListener('click', () => {
          if (!atelier.selectionnee) return;
          eq.value = b.dataset.equation ?? '';
          atelier.modifier(atelier.selectionnee.id, { equation: eq.value });
        }),
      );
    }
    document.getElementById('i-materiau')?.addEventListener('change', (e) => {
      if (atelier.selectionnee) atelier.modifier(atelier.selectionnee.id, { materiau: (e.target as HTMLSelectElement).value as CleMateriau });
    });
    $('i-dupliquer').addEventListener('click', () => atelier.dupliquer());
    $('i-supprimer').addEventListener('click', () => atelier.supprimer());
  }

  /** Met à jour les valeurs sans reconstruire (pour ne pas voler le focus pendant la frappe). */
  function rafraichirValeurs(f: Forme) {
    const poser = (id: string, v: number) => {
      const el = document.getElementById(id) as HTMLInputElement | null;
      if (el && document.activeElement !== el) el.value = String(Math.round(v * 100) / 100);
    };
    for (const [k, v] of Object.entries(f.dims)) poser(`i-d-${k}`, v);
    f.position.forEach((v, i) => poser(`i-p-${i}`, v));
    f.rotation.forEach((v, i) => poser(`i-r-${i}`, v));
    const nom = document.getElementById('i-nom') as HTMLInputElement | null;
    if (nom && document.activeElement !== nom) nom.value = f.nom;
    const message = document.getElementById('i-message');
    const eq = document.getElementById('i-equation') as HTMLInputElement | null;
    if (message && eq && document.activeElement !== eq) {
      eq.value = f.equation ?? '';
      eq.classList.remove('faux');
      message.textContent = atelier.message(f.id) ?? '';
    }
    const pente = $('i-pente');
    const texte = textePente(f);
    pente.textContent = texte ?? '';
    pente.hidden = !texte;
  }

  function textePente(f: Forme): string | null {
    let a = penteForme(f);
    let quoi = 'Pente';
    if (f.type === 'surface') {
      const r = echantillonner(f.equation ?? '', f.dims.etendue, Math.min(60, f.dims.precision));
      if (!r.ok) return null;
      a = penteMaxSurface(r.f);
      quoi = 'Pente la plus forte';
    }
    if (a === null) return null;
    const ok = peutGravir(Math.min(a, Math.PI / 2 - 1e-9), MU);
    return `${quoi} : ${fmt(a / DEG, 1)}° · limite pour μ = ${fmt(MU)} : ${fmt(angleLimite(MU) / DEG, 1)}° → ${ok ? 'le Marcheur peut monter' : 'le Marcheur glisse'}`;
  }

  // --- Mise à jour générale ---
  const etat = $('etat');
  function rafraichir() {
    const f = atelier.formeEnDirect();
    for (const b of modes) b.setAttribute('aria-pressed', String(b.dataset.mode === atelier.mode));
    ($('annuler') as HTMLButtonElement).disabled = !atelier.historique.peutAnnuler;
    ($('retablir') as HTMLButtonElement).disabled = !atelier.historique.peutRetablir;
    $('compte').textContent = `${atelier.formes.length} forme${atelier.formes.length > 1 ? 's' : ''}`;
    inspecteur.dataset.actif = f ? 'oui' : 'non';
    vide.hidden = !!f;
    corps.hidden = !f;
    if (!f) {
      idAffiche = null;
      etat.textContent = 'Clique sur une forme pour la choisir, ou ajoute-en une avec la barre de gauche.';
      return;
    }
    if (f.id !== idAffiche) {
      construireInspecteur(f);
      idAffiche = f.id;
    }
    rafraichirValeurs(f);
    etat.textContent = textePente(f) ?? `${f.nom} · ${DEFINITIONS[f.type].description}`;
  }
  atelier.surChangement(rafraichir);
  rafraichir();

  // --- Raccourcis clavier ---
  addEventListener('keydown', (e) => {
    const cible = e.target as HTMLElement;
    if (cible instanceof HTMLInputElement || cible instanceof HTMLTextAreaElement || dialogue.open) return;
    const ctrl = e.ctrlKey || e.metaKey;
    const touche = e.key.toLowerCase();
    if (ctrl && touche === 'z' && !e.shiftKey) { e.preventDefault(); atelier.annuler(); }
    else if (ctrl && (touche === 'y' || (touche === 'z' && e.shiftKey))) { e.preventDefault(); atelier.retablir(); }
    else if (ctrl && touche === 'd') { e.preventDefault(); atelier.dupliquer(); }
    else if (!ctrl && (e.key === 'Delete' || e.key === 'Backspace')) { e.preventDefault(); atelier.supprimer(); }
    else if (e.key === 'Escape') atelier.selectionner(null);
    else if (!ctrl && e.key === '1') atelier.changerMode('translate');
    else if (!ctrl && e.key === '2') atelier.changerMode('rotate');
    else if (!ctrl && e.key === '3') atelier.changerMode('scale');
  });

  // --- Aide ---
  $('bouton-aide').addEventListener('click', () => {
    const a = $('aide');
    a.hidden = !a.hidden;
    $('bouton-aide').setAttribute('aria-expanded', String(!a.hidden));
  });
}

function flash(b: HTMLElement, texte: string) {
  const avant = b.textContent;
  b.textContent = texte;
  setTimeout(() => (b.textContent = avant), 1400);
}
