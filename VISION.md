# AXIOME — l'univers vectoriel

> **« Axiome, c'est un monde ouvert où désormais toutes les lois du monde et de l'univers ne passent plus inaperçues à l'œil nu. »**
> (définition du fondateur, 2026-12-21)

Légende : ✅ décidé par le fondateur · 📏 mesuré · 💡 proposé, à valider · ⚠️ à vérifier

La vision précédente (atelier de formes et laboratoire, étapes 0 à 8) est archivée dans [`docs/VISION-v1.md`](./docs/VISION-v1.md).

---

## 1. Ce que la définition impose

Toute chose ajoutée à AXIOME doit répondre oui à trois questions. Sinon, elle n'entre pas.

1. **Quelle loi la produit ?** Rien n'est décoratif : la nuit vient de la rotation, la rivière de la pente, la chasse de la faim.
2. **Peut-on changer cette loi ?** Et voir les conséquences se propager, sans rien programmer de plus.
3. **La voit-on à l'œil nu ?** Dans le monde lui-même, en traits, pas dans un panneau à côté.

## 2. Ce qui change

| Avant (v1) | Maintenant ✅ |
|---|---|
| Une scène vide où l'on pose des formes | Un monde ouvert déjà là : le Soleil et neuf planètes |
| Un sol plat, un « bas » fixe | Des planètes rondes ; le bas est la direction où la masse attire |
| Des lois ajoutées par l'utilisateur | Des lois qui font tenir le monde, et que l'utilisateur modifie |
| Un seul personnage, le Marcheur | On peut être n'importe quel être vivant |
| 44 boutons dans la page 📏 | Des gestes ; presque rien à l'écran |

## 3. Le cœur : la chaîne des lois 💡

### 3.1 Quatre étages
Les lois sont rangées par dépendance. Chacune lit les étages du dessous, jamais ceux du dessus.

| Étage | Exemples | Ce qu'il produit |
|---|---|---|
| **1. Univers** | gravitation, mouvement, rayonnement | orbites, jours, saisons, poids, lumière reçue |
| **2. Planète** | température, pression, écoulement de l'eau, érosion | vents, pluie, rivières, neige, sols |
| **3. Vie** | photosynthèse, dépense d'énergie, croissance, hérédité | plantes, faim, fatigue, vieillesse, espèces |
| **4. Société** | confiance, partage, rareté, mémoire | clans, échanges, alliances, guerres |

### 3.2 Trois sortes de données, toujours distinguées
- **Une loi** : une équation et ses constantes, modifiables. Exemple : `F = G m₁ m₂ / r²`.
- **Un fait de départ** : ce qu'aucune loi simple ne donne. La masse de la Terre, l'inclinaison de son axe, la forme des continents. Modifiable aussi.
- **Une conséquence** : tout le reste. **Elle ne se règle jamais directement.** On ne règle pas « la nuit dure 12 h » ; on change la rotation.

Honnêteté : on ne calcule pas le monde atome par atome. Chaque loi est écrite **à l'échelle où elle se voit**. Aux étages 3 et 4, beaucoup sont des lois observées et simplifiées, et AXIOME le dira.

### 3.3 Exemples de réactions en chaîne

| On change… | …et il s'ensuit |
|---|---|
| L'inclinaison de la Terre passe à 0° | plus de saisons → climat fixe à chaque latitude → plus de migrations saisonnières |
| La pesanteur double (Terre deux fois plus massive) | poids double → sauts deux fois moins hauts → se déplacer coûte plus → il faut manger plus → moins de grands animaux |
| Le Soleil perd la moitié de sa masse | la Terre n'est plus retenue : à 35 UA après 20 ans 📏 → froid → l'eau gèle → les plantes meurent, puis ceux qui les mangent |
| La photosynthèse rend moins | moins d'herbe → moins de gazelles → moins de lions → clans affamés → tensions |

### 3.4 Comment c'est construit
Un **registre des lois** unique. Chaque loi y déclare son équation, ses constantes et leurs unités, ce qu'elle lit, ce qu'elle produit, son domaine de validité et son test contre un résultat connu. Le registre sert à tout : calculer, afficher l'équation, la modifier, et **remonter la chaîne** (« pourquoi ce lion court-il ? » → il a faim → son corps a dépensé → …).

L'**univers jumeau** (déjà là en v1) reste l'outil pour comparer : le même monde, une seule loi changée.

## 4. L'espace : de la graine au système solaire 💡

Un seul zoom continu, sans écran de chargement :
`graine (mm) → être (m) → paysage (km) → planète (10⁴ km) → système solaire (10¹⁰ km)`

- **Échelle vraie.** À cette échelle, une planète vue de loin est plus petite qu'un pixel. On trace donc son orbite et son nom, et elle prend forme quand on approche.
- **Précision.** La carte graphique compte à environ 16 km près à la distance de la Terre au Soleil 📏 : inutilisable pour une graine. Le calcul se fera en double précision (0,03 mm à cette distance 📏), dans un repère propre à chaque planète, et l'affichage sera toujours centré sur la caméra.
- **Détail à la demande.** Le relief se découpe en carreaux qui se précisent quand on approche.

**Essai fait le 2026-12-21** 📏 (calcul en 2D, sur le serveur) : Soleil et neuf planètes s'attirant tous mutuellement, 250 ans calculés en moins d'une demi-seconde, périodes retrouvées à moins de 1 %. Leçon : avec des planètes alignées au départ, Pluton est déviée par Neptune et sa période est fausse de 34 %. Il faut donc les **vraies positions de départ, en 3D**.

**Les neuf astres.** Mercure, Vénus, la Terre, Mars, Jupiter, Saturne, Uranus, Neptune, et Pluton (classée planète naine depuis 2006, gardée comme neuvième). Plus la Lune, nécessaire aux marées.
**Jupiter, Saturne, Uranus et Neptune n'ont pas de sol** : y « être », c'est flotter ou s'enfoncer dans l'atmosphère. On le montrera tel quel.

## 5. Le temps 💡

Une vie humaine et une orbite ne se regardent pas à la même vitesse. Le temps s'accélère donc à volonté :

| Allure | Ce qu'on voit |
|---|---|
| × 1 | un geste, une chute, une chasse |
| × 60 (un jour en 24 min) | la vie d'un clan ; **allure par défaut** |
| un an par minute | saisons, naissances, vieillesse, orbites |
| plus vite | population, civilisations |

Conséquence importante : plus le temps va vite, moins on peut simuler chaque individu. Voir §7.3.

## 6. La nature 💡

Tout découle du relief, du Soleil et de l'eau.

- **Relief** : les vrais continents et océans (données publiques d'altitude ⚠️ source et licence à vérifier), détaillés de près par des lois d'érosion.
- **Eau** : elle descend la pente, creuse, s'accumule. Sources, rivières, lacs et mers en résultent. Le niveau de la mer est modifiable.
- **Climat** : lumière reçue (latitude, saison) + altitude + distance à la mer → température, vent, pluie, neige.
- **Végétation** : chaque plante pousse là où la lumière, l'eau et la chaleur lui suffisent. Forêt, savane et désert ne sont pas dessinés : ils apparaissent.
- **Grottes** : creusées par l'eau dans la roche qui se dissout. Elles servent d'abri.

## 7. La vie 💡

### 7.1 Un seul modèle d'être vivant
Du criquet à l'humain, même structure ; seuls les chiffres changent.

- **Un corps** : masse, membres, vitesse, force. Il obéit aux mêmes lois que tout le reste.
- **Une réserve d'énergie** : manger remplit, vivre et bouger vident. À zéro, il meurt.
- **Des sens** : il ne sait que ce qu'il voit, entend ou sent. Pas de triche.
- **Des besoins** : faim, soif, sommeil, chaleur, sécurité, compagnie, reproduction. À chaque instant, le plus pressant l'emporte, pondéré par le danger et la distance.
- **Un cycle** : naître, grandir, se reproduire, vieillir, mourir, puis nourrir le sol.
- **Une hérédité** : l'enfant mélange ses parents, avec de petites variations. L'évolution en découle.

Troupeau, chasse à l'affût, vie près de l'eau : ces comportements doivent **apparaître** parce qu'ils aident à survivre. ⚠️ C'est le pari le plus incertain ; certains instincts devront être donnés au départ, et on le dira.

### 7.2 Les huit premières espèces
Le plus petit ensemble qui forme une chaîne fermée, dans une savane au bord de l'eau :

| Espèce | Rôle |
|---|---|
| Herbe | base de tout |
| Arbre à fruits | nourriture, ombre, bois ; a besoin de l'abeille |
| Abeille | insecte : pollinise, vit en société |
| Criquet | insecte herbivore, prolifère vite |
| Poisson | vie dans l'eau |
| Gazelle | herbivore, vit en troupeau |
| Lion | carnivore, vit en groupe |
| Humain | omnivore, apprend et transmet |

### 7.3 Trois niveaux de simulation
Mesure 📏 : 10 000 êtres qui regardent leurs voisins et décident = 7 ms sur le serveur (50 000 = 34 ms). Un téléphone sera plus lent ⚠️ à mesurer. On ne simulera donc pas une planète entière être par être.

1. **Près de toi** : chaque être, son corps, ses décisions.
2. **Dans la région** : des groupes (un troupeau, un clan).
3. **Ailleurs** : des populations, par équations.

Règle stricte : passer d'un niveau à l'autre **ne crée ni ne supprime personne**. Un être que tu as suivi garde son identité.

### 7.4 Les humains
Époque préhistorique : pas de ville, de petites communautés dispersées. En plus du modèle commun :

- **Mémoire** des lieux et des personnes ; **confiance** qui monte (partage, aide) ou descend (vol, violence).
- **Savoirs** découverts puis transmis : feu, outils, pêche, abri, soin. Un savoir se perd si personne ne l'apprend.
- **Clans** : nés de la parenté et de la confiance. **Alliances, échanges, guerres** : issus de la rareté, de la mémoire et de la confiance, jamais d'un tirage au sort.
- **Langage** : gestes et signes tracés, pas de phrases.

Leur intelligence est faite de règles lisibles, pas d'une IA externe : on doit pouvoir demander « pourquoi ? » à tout moment. Ce sera crédible et parfois surprenant, mais pas égal à un vrai esprit humain. Naissances, chasse et guerre sont montrées avec sobriété.

## 8. La prise en main 💡

Aucun bouton permanent. **Les mêmes gestes pour tous les êtres** ; c'est le corps qui leur donne leur sens.

| Geste | Effet | Exemples |
|---|---|---|
| **Toucher** | y aller, ou agir dessus | marcher, boire, cueillir, saluer |
| **Poser et glisser** | se diriger ; plus loin = plus vite | marcher, courir, nager, voler |
| **Balayer d'un coup** | un élan dans cette direction | humain : sauter, lancer · lion : bondir · abeille : décoller |
| **Appui long** | **l'œil des lois** : forces, équations, le pourquoi | sur un être, une rivière, une planète |
| **Double toucher** | devenir cet être | un lion, un criquet, un humain |
| **Deux doigts : glisser** | tourner la vue | |
| **Deux doigts : pincer** | changer d'échelle | de la graine au système solaire |
| **Deux doigts : tourner** | tourner le temps, comme une montre | ralentir, accélérer, revenir |

- **Modifier une loi** : dans l'œil des lois, on fait glisser un nombre **dans l'équation elle-même**. Le monde réagit aussitôt. Un geste inverse rend la valeur réelle.
- **Apprendre** : un geste est montré une seule fois, au moment où il sert.
- **État du corps** : visible sur le corps (posture, souffle, démarche), pas dans des jauges.
- **Ordinateur** : chaque geste a son équivalent à la souris et au clavier.
- Retour en arrière : limité aux derniers instants ; un monde vivant entier est trop lourd à rembobiner loin.

## 9. Le style ✅ (inchangé)

Fil de fer, volumes voilés, arêtes fines ; lumière façon *Sky* ; personnages façon Alan Becker ; aucune couleur, surbrillance ni trait épaissi pour signaler quelque chose. Forces visibles au moment où elles agissent, puis elles s'effacent. Narrateur en sous-titre. L'eau, le vent et la chaleur se disent par le mouvement des traits.

## 10. Architecture 💡

- **Noyau** (`src/noyau/`) : temps, unités, registre des lois, repères, hasard reproductible. Aucun affichage dedans, donc testable à fond.
- **Univers, planète, vie, société** : un dossier par étage de lois. Un étage n'importe jamais celui du dessus (vérifié par un test).
- **Calcul séparé de l'affichage** (Web Worker) : l'image reste fluide même si la simulation peine.
- **Même départ + mêmes actions = même monde.** On sauvegarde la graine et les changements, pas le monde entier.
- Toujours une application web, Three.js, TypeScript, téléphone en paysage et ordinateur.

### Ce que devient le code actuel

| Partie | Sort |
|---|---|
| Style des traits, ciel, ambiance, flèches des forces, narrateur, analyseur d'équations | **Gardé** |
| Marcheur : pose et animation | **Gardé**, premier corps du modèle commun |
| Marcheur, billes, gravats : déplacement | **À reprendre** : « le bas » y est écrit en dur, le sol est supposé plat |
| Caméra | **À reprendre** : elle s'arrête à 2 km 📏 |
| Lois : recueil, unités, univers parallèle | **À généraliser** en registre |
| Treillis (ponts, tours) | **Gardé de côté** : servira quand les humains bâtiront |
| Panneaux, barre de boutons, atelier de formes, expériences | **Retirés du monde**, conservés à part |

## 11. Le plan d'attaque 💡

Chaque phase est jouable, validée par toi avant la suivante, et **rend ses propres lois visibles et modifiables**.

| # | Phase | Ce que tu peux faire | Terminé quand… |
|---|---|---|---|
| **1** | **Le Grand Zoom** : noyau, registre, gestes, Soleil et planètes | Plonger du système solaire au sol terrestre ; changer G ou la masse du Soleil et voir les orbites répondre | périodes à 1 % près ; zoom sans saut ni tremblement ; aucun bouton |
| **2** | **Marcher sur les mondes** | Marcher sur les planètes solides, flotter dans les gazeuses ; jour, nuit, saisons | poids exact partout ; durée du jour issue de la rotation |
| **3** | **La Terre** : relief, eau, climat | Suivre une rivière de sa source à la mer, entrer dans une grotte | l'eau descend toujours ; désert et neige bien placés |
| **4** | **Le végétal** | Voir une graine devenir arbre, une forêt avancer | les paysages apparaissent sans être dessinés |
| **5** | **L'animal** | Devenir abeille, criquet, poisson, gazelle, lion | l'équilibre tient plusieurs générations sans aide |
| **6** | **L'humain** | Vivre dans un clan : manger, apprendre, élever, vieillir | un savoir se transmet ou se perd |
| **7** | **Les peuples** | Échanger, s'allier, combattre, faire la paix | chaque guerre a une cause qu'on peut remonter |

La phase 1 est la plus importante : si les fondations sont justes, le reste s'ajoute sans tout refaire. Les phases 5 à 7 sont les plus incertaines et demanderont beaucoup de réglages.

### Phase 1 en détail
1. Noyau : temps, unités, repères en double précision, registre des lois, tests.
2. Soleil, neuf planètes, Lune : vraies positions de départ en 3D, gravitation entre tous.
3. Affichage : orbites en traits, planètes qui prennent forme, zoom continu jusqu'au sol.
4. Gestes : toucher, glisser, pincer, tourner, appui long ; équivalents à la souris.
5. L'œil des lois : toucher l'équation de la gravitation et la changer.
6. Mesure de la fluidité sur téléphone, avant d'aller plus loin.

## 12. Les risques

- **Fluidité sur téléphone.** Mesurée à chaque phase ; le détail baisse avant la fluidité.
- **Équilibre de la vie.** Un écosystème simulé s'effondre facilement. D'où huit espèces seulement, et des essais automatiques sur des centaines d'années.
- **Lois extrêmes.** Certaines modifications détruiront le monde. C'est voulu ; on doit pouvoir revenir au monde réel d'un geste.
- **Taille du projet.** On ne commence pas une phase tant que la précédente n'est pas solide.

## 13. À décider

| # | Question | Recommandation |
|---|---|---|
| 1 | La Terre : vraie ou inventée ? | **Vraie** : on reconnaît le monde, et les lois se vérifient |
| 2 | Sur une planète mortelle, l'être meurt-il ? | **Oui pour un vivant.** Le Marcheur, lui, est un explorateur protégé qui va partout |
| 3 | Que se passe-t-il quand l'être qu'on incarne meurt ? | On redevient regard, libre d'en choisir un autre ; le monde continue |
| 4 | L'atelier et les expériences actuels ? | Conservés à part, plus dans le monde |

---

## Journal

- 2026-12-21 — Nouvelle définition donnée par le fondateur ; vision et plan réécrits (v2). Essais de faisabilité : orbites des neuf planètes, coût de décision des êtres vivants, précision des nombres. Aucun code du jeu modifié.
