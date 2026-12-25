import './commandes.css';

/** Les boutons ronds de celui qu'on mène, les mêmes sur le terrain d'essai et dans le monde. Chaque lieu dit ses pouvoirs et ce que l'aide ajoute. */
export function poserCommandes(ou: HTMLElement, o: { pouvoirs: string; touches?: string; aide?: string }): void {
  ou.innerHTML = `
<div id="effets-corps" aria-hidden="true"></div><div id="voile"></div>
  <div id="jauges" hidden></div>
  <div id="haut"><button id="b-sac" type="button" class="rond" aria-expanded="false" hidden></button><button id="b-redevenir" type="button" class="rond"></button><button id="b-quitter" type="button" class="rond"></button><button id="b-pouvoirs" type="button" class="rond"></button><button id="b-menu" type="button" class="rond" aria-expanded="false"></button></div>
  <div id="v-menu" class="tiroir" role="group" aria-label="Vue, réglages et aide" hidden><button id="b-vue" type="button" class="rond"></button><button id="b-posture" type="button" class="rond" aria-expanded="false"></button><button id="b-son" type="button" class="rond"></button><button id="b-reglages" type="button" class="rond" aria-expanded="false"></button><button id="b-aide" type="button" class="rond"></button></div>
  <div id="v-reglages" class="tiroir" role="group" aria-label="Régler la vue" hidden><label for="m-regard">Sensibilité<input id="m-regard" type="range" min="0.3" max="2" step="0.05"></label><label for="m-loin">Distance<input id="m-loin" type="range" min="1.8" max="7" step="0.1"></label><label for="m-cote">Épaule<input id="m-cote" type="range" min="-1" max="1" step="0.1"></label></div>
  <div id="gauche"><button id="b-courir" type="button" class="rond"></button><button id="b-poses" type="button" class="rond"></button></div>
  <div id="droite"><button id="b-sauter" type="button" class="rond"></button><button id="b-regard" type="button" class="rond" data-picto="autour" title="Regarder autour" aria-pressed="false" hidden></button><button id="b-oeil" type="button" class="rond" hidden></button><button id="b-frapper" type="button" class="rond"></button><button id="b-garde" type="button" class="rond"></button><button id="b-baisser" type="button" class="rond"></button><button id="b-ramper" type="button" class="rond"></button><button id="b-laisser" type="button" class="rond" data-picto="fermer" title="Laisser ce plan" hidden></button><button id="b-prendre" type="button" class="rond"></button><button id="b-recharger" type="button" class="rond" hidden></button></div>
  <div id="v-posture" class="tiroir roue" role="group" aria-label="Les gestes" hidden>
    <button type="button" class="rond" data-picto="perplexe" title="S'interroger" data-geste="perplexe"></button>
    <button type="button" class="rond" data-picto="refuse" title="Refuser" data-geste="refuse"></button><button type="button" class="rond" data-picto="bras_croises" title="Croiser les bras" data-geste="bras_croises"></button><button type="button" class="rond" data-picto="danse" title="Danser" data-geste="danse"></button><button type="button" class="rond" data-picto="applaudit" title="Applaudir" data-geste="applaudit"></button><button type="button" class="rond" data-picto="salue" title="Saluer" data-geste="salue"></button>
    <button type="button" class="rond" data-picto="fermer" title="Fermer" data-fermer></button><output></output>
  </div>
  <div id="v-pouvoirs" class="tiroir roue" role="group" aria-label="Pouvoirs" hidden>
    ${o.pouvoirs}
    <button type="button" class="rond" data-picto="fermer" title="Fermer" data-fermer></button><output></output>
  </div>
  <div id="v-sac" class="tiroir" role="group" aria-label="Le sac" hidden></div>
  <div id="v-table" class="tiroir" role="dialog" aria-label="La table de dessin" hidden></div>
  <div id="v-maison" class="tiroir" role="dialog" aria-label="La table de l’architecte" hidden></div>
  <div id="v-arme" class="tiroir" role="dialog" aria-label="La table de l’armurier" hidden></div>
  <div id="rapides" role="group" aria-label="À portée de main" hidden></div>
  <div id="v-visages" class="tiroir" role="group" aria-label="Quel humain devenir" hidden><button type="button" class="rond" data-picto="fermer" title="Fermer" data-fermer></button></div>
  <div id="v-aide" class="tiroir">
    <b class="souris">Z Q S D</b><span class="souris">marcher, reculer</span><b class="souris">Maj</b><span class="souris">courir</span><b class="souris">Espace</b><span class="souris">sauter, encore : voler</span><b class="souris">C</b><span class="souris">s'accroupir, plonger</span><b class="souris">N</b><span class="souris">à plat ventre, ramper</span><b class="souris">Alt</b><span class="souris">tenir : regarder autour sans tourner</span><b class="souris">P</b><span class="souris">saluer, danser et autres gestes</span><b class="souris">E</b><span class="souris">ramasser, poser, nourrir le feu</span><b class="souris">I</b><span class="souris">le sac (en humain) : ce que l'on y choisit s'assemble</span><b class="souris">Y</b><span class="souris">recharger une arme à feu ; A ou clic droit : la mettre en joue</span><b class="souris">1 à 4</b><span class="souris">ce que tu gardes à portée de main</span><b class="souris">F ou clic</b><span class="souris">attaquer ; tenir : viser</span><b class="souris">A ou clic droit</b><span class="souris">se protéger</span><b class="souris">V</b><span class="souris">1re ou 3e personne</span><b class="souris">R</b><span class="souris">quitter le corps, y revenir</span>${o.touches ?? '<b class="souris">G, T</b><span class="souris">pesanteur, pouvoirs</span>'}
    <p class="souris">Glisse pour regarder. Un clic confie la souris au regard, Échap la rend.</p>
    <b class="doigt" data-picto="saut"></b><span class="doigt">sauter ; deux fois, voler</span><b class="doigt" data-picto="court"></b><span class="doigt">courir, ou manche à fond</span><b class="doigt" data-picto="frappe"></b><span class="doigt">attaquer ; tenir : viser</span><b class="doigt" data-picto="garde"></b><span class="doigt">se protéger</span><b class="doigt" data-picto="recharge"></b><span class="doigt">recharger une arme à feu</span><b class="doigt" data-picto="accroupi"></b><span class="doigt">s'accroupir, plonger</span><b class="doigt" data-picto="rampe"></b><span class="doigt">à plat ventre, ramper</span><b class="doigt" data-picto="autour"></b><span class="doigt">tenir et glisser : regarder autour</span><b class="doigt" data-picto="ramasse"></b><span class="doigt">ramasser, poser</span><b class="doigt" data-picto="sac"></b><span class="doigt">le sac (en humain) : ce que l'on y choisit s'assemble</span><b class="doigt" data-picto="salue"></b><span class="doigt">saluer, danser et autres gestes</span><b class="doigt" data-picto="pouvoir"></b><span class="doigt">pouvoirs, prendre forme humaine</span><b class="doigt" data-picto="dort"></b><span class="doigt">quitter le corps</span><b class="doigt" data-picto="oeil"></b><span class="doigt">1re ou 3e personne</span>
    <p class="doigt">Glisse le doigt à droite pour regarder.</p>${o.aide ?? ''}
  </div>
  <div id="manche"><i></i></div>
  <div id="viseur" hidden></div><div id="lunette" hidden></div>`;
}
