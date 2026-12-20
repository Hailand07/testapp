import { DEFIS, EXPERIENCES } from '../experiences/catalogue';
import type { Banc } from '../experiences/banc';
import { deballer, lienDe } from '../experiences/partage';

/**
 * Le panneau « Expériences » (étape 7) :
 *  - les expériences célèbres, en un clic, racontées par le narrateur ;
 *  - les défis, avec leur consigne, l'état de l'essai et le meilleur score ;
 *  - partager la scène (formes, lois, structures) par un lien, ou ouvrir un lien reçu ;
 *  - revenir à sa propre scène.
 */

const echapper = (t: string) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export function brancherExperiences(banc: Banc, o: { fermerSurEssai: () => boolean }): { basculer(v?: boolean): void; ouvrirLien(texte: string): boolean } {
  const $ = (id: string) => document.getElementById(id) as HTMLElement;
  const bouton = $('b-experiences');
  const liste = $('exp-liste');
  const defis = $('exp-defis');
  const encours = $('exp-encours');
  const champ = $('partage-lien') as HTMLInputElement;
  const avis = $('partage-avis');
  let ouvert = false;

  const basculer = (v = !ouvert) => {
    ouvert = v;
    document.body.classList.toggle('exp-ouvertes', v);
    bouton.setAttribute('aria-pressed', String(v));
  };
  bouton.addEventListener('click', () => basculer());
  $('exp-fermer').addEventListener('click', () => basculer(false));

  liste.innerHTML = EXPERIENCES.map(
    (e) => `<article class="carte-exp">
      <div class="ligne-titre"><b>${echapper(e.nom)}</b><button class="mini" data-exp="${e.id}">Lancer</button></div>
      <p class="qui">${echapper(e.qui)}</p>
      <p class="desc">${echapper(e.resume)}</p>
    </article>`,
  ).join('');

  const dessinerDefis = () => {
    defis.innerHTML = DEFIS.map((d) => {
      const r = banc.records[d.id];
      const etat = r?.reussi ? `Réussi${r.meilleur !== undefined && d.score ? ` · meilleur : ${r.meilleur} ${d.score}` : ''}` : 'À relever';
      return `<article class="carte-exp">
        <div class="ligne-titre"><b>${echapper(d.nom)}</b><button class="mini" data-defi="${d.id}">Commencer</button></div>
        <p class="qui">${echapper(etat)}</p>
        <p class="desc">${echapper(d.consigne)}</p>
      </article>`;
    }).join('');
  };

  const dessinerEnCours = () => {
    const c = banc.courant;
    $('partage-revenir').hidden = !banc.peutRevenir;
    if (!c) {
      encours.hidden = true;
      return;
    }
    encours.hidden = false;
    const defi = c.sorte === 'defi';
    $('exp-titre').textContent = defi ? `Défi : ${c.d.nom}` : c.e.nom;
    $('exp-etat').textContent = defi ? (c.verdict.etat === 'reussi' ? `Réussi. ${c.verdict.message}` : c.verdict.message || c.d.consigne) : c.e.qui;
    $('exp-etat').dataset.etat = defi ? c.verdict.etat : '';
    const essayer = $('exp-essayer');
    essayer.hidden = !defi;
    if (defi) essayer.textContent = c.d.essai === 'tir' ? 'Tirer' : 'Traverser';
  };

  banc.surChangement = () => {
    dessinerDefis();
    dessinerEnCours();
  };
  dessinerDefis();
  dessinerEnCours();

  $('experiences').addEventListener('click', (ev) => {
    const b = (ev.target as HTMLElement).closest<HTMLButtonElement>('button');
    if (!b) return;
    if (b.dataset.exp) banc.lancerExperience(b.dataset.exp);
    else if (b.dataset.defi) banc.lancerDefi(b.dataset.defi);
    else return;
    b.blur();
  });
  $('exp-rejouer').addEventListener('click', () => banc.rejouer());
  $('exp-arreter').addEventListener('click', () => banc.arreter());
  $('exp-essayer').addEventListener('click', () => {
    banc.essayer();
    // Sur un petit écran, on dégage la vue pour regarder l'essai.
    if (o.fermerSurEssai()) basculer(false);
  });

  // --- Partager ---
  $('partage-creer').addEventListener('click', async () => {
    const lien = lienDe(location.href, banc.paquet());
    champ.value = lien;
    champ.select();
    try {
      await navigator.clipboard.writeText(lien);
      avis.textContent = 'Lien copié : la scène, ses lois et ses structures sont dedans.';
    } catch {
      avis.textContent = 'Lien prêt : copie-le depuis le champ.';
    }
  });
  const ouvrirLien = (texte: string): boolean => {
    const p = deballer(texte);
    if (!p) return false;
    banc.arreter();
    banc.poser(p);
    banc.dire('Scène partagée', `${p.formes.length} forme${p.formes.length > 1 ? 's' : ''} et ${p.lois.length} loi${p.lois.length > 1 ? 's' : ''} chargées.`);
    return true;
  };
  $('partage-ouvrir').addEventListener('click', () => {
    avis.textContent = ouvrirLien(champ.value) ? 'Scène ouverte.' : 'Ce n’est pas un lien de scène AXIOME.';
  });
  $('partage-revenir').addEventListener('click', () => {
    banc.revenir();
    avis.textContent = 'Ta scène est revenue.';
  });

  return { basculer, ouvrirLien };
}
