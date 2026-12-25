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
| × 60 (un jour en 24 min) | la vie d'un clan ; **allure par défaut au sol** |
| un jour toutes les 40 à 70 s | le globe |
| 20 jours par seconde | le système solaire |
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

### 7.1 bis Organes, blessures et mort (demande du fondateur, 2026-12-22)
- **Décidé** : chaque animal a ses principaux organes ; il peut être blessé et en mourir. Une flèche blesse ou tue selon les dégâts qu'elle cause, toujours par les lois. En regard Axiome, le cœur se voit : **rouge vif, et il bat**. C'est une exception voulue à l'absence de couleur : ce rouge montre un organe, jamais un signal d'interface.
- **Décidé** : chaque animal a des instincts à l'égard de tout ce qui l'entoure.
- **Décidé (2026-12-23)** : **du gore, parce qu'AXIOME, c'est la réalité.** Le sang coule, tache et fait des flaques ; un os cassé peut sortir ; un corps mort reste où il est tombé. Cette règle remplace l'ancienne discrétion. Elle vaut pour les humains comme pour les bêtes. 💡 Sa limite, proposée : tout ce qu'on montre vient d'une loi (une plaie profonde saigne plus), rien n'est ajouté pour l'effet ; et on ne montre ni plaie ni dépouille d'un enfant.
- 💡 Pas de points de vie : la flèche a une masse et une vitesse, elle s'enfonce selon son énergie et ce qu'elle traverse ; l'organe touché perd sa fonction, le sang coule, et la mort en résulte (ou la guérison).
- 💡 L'instinct ne se règle pas espèce contre espèce : il répond à ce qui est perçu (taille, vitesse, approche, odeur, bruit) ; ses réglages s'héritent.
- 💡 Les insectes n'ont ni sang rouge ni cœur comme le nôtre : leur cœur est un tube le long du dos, à montrer tel quel.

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

## 7 bis. Le Marcheur, l'incarnation et la survie (vision du fondateur, 2026-12-23)

Cette partie remplace ce qui la contredit ailleurs : « on peut être n'importe quel être », « aucun bouton permanent », et l'ancien ordre des phases 4 et 5.

### Ce que le fondateur a décidé ✅
- **Le Marcheur est le joueur**, présent dans AXIOME. Il peut tout dès le début : changer les règles de l'univers, voler, ne jamais se fatiguer ni se blesser. Les êtres ne perçoivent le joueur qu'à travers lui et ignorent que quelqu'un le mène.
- **Son apparence** ne ressemble à rien d'autre dans AXIOME : mi-humaine. Les êtres intelligents le remarquent.
- **Ses pouvoirs passent par lui** (validé tel qu'expliqué) : sur tout l'univers (il lève la main, la pesanteur change), autour de lui (pluie, rocher, rivière, feu, plaie guérie), sur lui-même (obéir aux lois ou s'en libérer). Il ne vieillit pas : les générations passent, il reste.
- **Chacun le juge sur ce qu'il a perçu** : la gazelle s'habitue ou fuit, le lion l'évite ou le suit, l'humain se souvient, cherche à comprendre et raconte. Un acte sans témoin laisse un effet sans cause connue, qu'ils expliquent à leur façon.
- **Sa légende lui échappe** : le récit d'un témoin se déforme de génération en génération ; un clan le vénère, un autre le craint. L'intérêt n'est ni un score ni une mission, mais ce qu'il laisse derrière lui.
- **Quand le joueur quitte son corps** pour parcourir AXIOME librement, le Marcheur s'endort. Ceux qui sont près de lui le voient et réagissent comme de vrais témoins.
- **Le mode survie** : le Marcheur prend une apparence humaine (homme, femme ou enfant). Il perd aussitôt toutes ses facultés et devient un humain ordinaire : besoins, sensibilité, survivre, se protéger, se nourrir, se reproduire.
- **Une vraie prise en main** : boutons pour les actions primaires ; vue à la première et à la troisième personne ; marcher, courir, nager, sauter, reculer, s'accroupir, s'asseoir, se coucher, ramasser, frapper, se protéger.
- **Le principe de Minecraft, en plus réaliste** : inventaire, sac, outils, atelier selon ce qu'on possède ; couper le bois, creuser, extraire ; torche, couteau, hache, vêtements ; les outils s'usent selon l'usage et la dureté.
- **Les richesses du sol naissent des lois** : noyau de la Terre, or, diamant (bien plus rare). Rien n'est semé au hasard.
- **La chimie** : fabriquer des matières par réactions, à partir des ressources naturelles.
- **Le savoir** : explorer, découvrir, apprendre, pratiquer, enseigner, transmettre, améliorer. Un peuple plus curieux a plus de chances de découvrir, donc de grandir. Question ouverte : la curiosité est-elle innée ou vient-elle de l'influence ?

### Ce qui est proposé 💡
- **Trois états, jamais mélangés** : *Marcheur* (tout-puissant, les lois se changent), *esprit* (vue libre, le corps dort), *humain* (les lois ne se changent plus, on les subit).
- **Le sommeil vu par les autres** : sursaut, appel, approche prudente, toucher, puis selon la confiance : veiller, porter à l'abri, fuir, voler. Un premier évanouissement effraie ; le dixième est connu, et peut devenir un rite.
- **La mort de l'humain** : le Marcheur se relève là où l'humain est mort (changé le 2026-12-23 : on voit ainsi le corps qu'il laisse). Le corps humain reste, les siens le pleurent, ses objets et ce qu'il a enseigné demeurent. On peut continuer par un de ses enfants devenu grand.
- **La transformation peut être vue** : un témoin saura, et le racontera.
- **Devenir un animal** passe aussi par le Marcheur, avec la même règle : on prend le corps et ses limites. Plus tard.
- **Le sac a un poids et un volume** ; ce qu'on porte se voit sur le corps et ralentit. État du corps visible sur lui, et dans des jauges (décision du fondateur, 2026-12-23).
- **Pas de recettes à deviner dans une grille** : on rapproche des choses et leurs propriétés décident (dureté, tranchant, fibre, point de fusion). Un caillou dur en taille un plus tendre.
- **La géologie** : le lourd coule vers le noyau, sa chaleur remue les roches ; l'or se dépose dans les veines d'eau chaude, puis dans le sable des rivières ; le diamant se forme vers 150 km de profondeur et remonte par de rares cheminées volcaniques. Changer la chaleur du noyau change donc où sont les richesses.
- **La chimie par étapes** : éléments, matières, réactions (chaleur, air, proportions), masse conservée. Le bois donne le charbon, qui avec le soufflet fond le cuivre (1 085 °C), puis réduit le fer. Les réactions vraies et utiles d'abord ; « n'importe quelle matière » est un horizon, pas une promesse.
- **La curiosité, les deux** : une part innée, variable d'un individu à l'autre comme les autres traits, et une part acquise (sécurité, temps libre, réaction des aînés). Elle a son prix : essayer coûte du temps et des dangers. Aucun peuple n'est déclaré meilleur : le même enfant élevé ailleurs devient autre. L'œil des lois dira la part de chacune.
- **Ce qui fait une grande nation** : la curiosité seule ne suffit pas. Il faut assez de monde pour garder les savoirs, de quoi nourrir ceux qui cherchent, des voisins avec qui échanger.
- **Sobriété** : la reproduction ne concerne que les adultes et n'est jamais montrée ; un personnage enfant ne vit que sa vie d'enfant.

### Son apparence ✅ : les cinq sont gardées, le Ciel inversé par défaut (`marcheur.html`)
Même squelette et mêmes gestes qu'un humain, plus grand, d'une matière que rien d'autre n'a.
1. **Le Ciel inversé** : un corps ouvert sur le ciel ; le jour on y voit la nuit, la nuit on y voit le jour ; ses étoiles pâlissent quand il dort. *Par défaut* : il se reconnaît de loin à toute heure, et c'est une loi (le ciel de l'autre côté du monde).
2. **L'Inachevé** : une moitié d'homme, une moitié de traits.
3. **Les Éclats** : des morceaux de papier blanc que rien n'attache.
4. **L'Astrolabe** : un cristal et des anneaux à la place de la tête, un manteau.
5. **Le Sylvestre** : pierre, écorce, mousse et ramure.

### Les corps, les vêtements et les mouvements ✅ (corps et vêtements validés le 2026-12-23)
Refusé par le fondateur : les poses calculées à la main (l'assise venait d'un humain au bord du feu), l'apparence des humains, les boutons en texte.
- **Des captures de vraies personnes** (base de l'université Carnegie Mellon, usage libre avec mention) pour ce que l'on fait sans cesse : attendre, marcher (deux démarches, relevées sur deux personnes), trottiner, courir, reculer, marcher accroupi, s'asseoir, se coucher, se relever, sauter sur place, sauter en courant, ramasser, lancer, frapper, se garder, saluer. Le reste (nager, voler, danser, applaudir, en tailleur, à genoux…) vient toujours de Quaternius (CC0).
- **Le corps a du poids** : il met une demi-seconde à prendre son pas, autant à s'arrêter ; il ralentit pour se retourner, se penche pour partir et dans les virages. Avant de sauter il plie les genoux ; en l'air, sa pose suit la montée et la chute (sur la Lune, le même saut dure plus longtemps) ; il amortit en se recevant.
- **Aucun à-coup entre deux gestes** : chacun vient et s'en va comme un membre qui a du poids. Pour se coucher, on s'assied d'abord ; pour repartir, on se relève. Assis, le bassin est vraiment posé par terre, pieds et mains au sol (`asseoir`, dans `outils/captures.mjs`). Le pied posé ne glisse pas (mesuré).
- **Mouvements acceptés par le fondateur** (« c'est beaucoup mieux »). Reste, plus tard ✅ : **sauter selon le pied d'appui** (en pleine course, l'élan part du pied posé au sol à cet instant).
- **Neuf humains** (quatre hommes, quatre femmes, un enfant), à choisir par leur portrait : jeunes et vieux, teints, traits et coiffures variés. Les proportions viennent de MakeHuman (CC0) ; **le dessin des facettes est fait à la main**, le même pour tous : 2 914 facettes placées sur ce qui fait un visage (paupières, arête du nez, lèvres, mâchoire), mains à cinq doigts, pieds à cinq orteils. Les yeux sont de vrais globes : ils arrivent les premiers sur ce qu'ils regardent, la tête suit, ils sautent d'un détail à l'autre et clignent. Les plis ne sont tracés que là où la forme tourne.
- **Les vêtements sont des tissus, indépendants du corps** (demande du fondateur) : pagne, drapé, corsage, robe, tunique, cape, manteau (`tissu.ts`). La même coupe s'ajuste à tous les corps. Une étoffe est faite de fils qui ne s'étirent presque pas ; elle pèse selon la pesanteur du lieu, prend le vent et l'eau, est poussée par le corps, et ne tient qu'à la ceinture ou à l'épaule. Sur la Lune, la cape retombe moins vite.
- **Au repos, le calme** (retour du fondateur : les petits mouvements semblaient accélérés). La capture n'était pas accélérée, mais la personne filmée bougeait sans cesse et le souffle montait à 34 par minute dans certaines postures. Maintenant : environ 14 souffles par minute, le poids passe d'un pied à l'autre toutes les dix à vingt secondes, en trois secondes ; le souffle ne s'accélère qu'après l'effort.
- Simplifications ⚠️ : une cape levée par le bras cache le carquois au lieu de s'y accrocher ; un pan passé entre les jambes peut être traversé un court instant ; une étoffe ne se touche pas elle-même et ne touche pas celle d'un autre ; une jupe ignore les bras ; en pleine course, une cuisse peut dépasser un instant d'une tunique courte ; les vêtements ne se retirent pas encore à la main (ce sera un objet, avec la survie).

### Retour du fondateur sur le deuxième essai ✅ (2026-12-23)
- **Mouvements** : la variété est bonne, mais ils sont trop brusques. Il les veut naturels, « très proches des humains normaux », pas comme dans un jeu. Le saut est à refaire ; s'asseoir et se coucher ne doivent pas être exagérés.
- **Visages** jugés laids, le corps un peu : à redessiner pli par pli, sur une planche où il choisit.
- **Boutons** : la roue des gestes est bonne. Toujours là : manche, courir, sauter, assis/debout, attaque, défense. **L'attaque dépend de ce que tient la main** : rien, le poing ; un couteau poignarde ; un arc tire. Viser et recharger n'apparaissent que si l'arme le demande. Le reste ne vient que lorsqu'il sert : ne pas remplir l'écran.
- **Style des boutons** : sombre et transparent, dans l'esprit de *Sky*.
- **Quitter le corps ne remplace jamais le zoom** : dans le monde, l'exploration du sol au système solaire reste telle quelle.
- La règle AXIOME des boutons (validée avec le plan) : l'action vient des propriétés de l'objet (ce qui tranche coupe, ce qui est lourd assomme, ce qui est élastique propulse), jamais d'une liste d'armes. Les armes à feu attendent la chimie.
- **Ordre, chaque étape validée avant la suivante** : 1. les mouvements ; 2. la planche de visages ; 3. les boutons, avec une pierre, un couteau, une lance et un arc. Tout reste sur le terrain d'essai.

### Ce que l'on tient, et les boutons ✅ (étape 3, validée le 2026-12-23)
Un objet n'est décrit que par ce qu'il est : masse, longueur, pointe, tranchant, ressort, freinage de l'air. L'action s'en déduit ; un objet jamais prévu trouve donc son geste.

| En main | Appui bref | Appui tenu, puis lâché |
|---|---|---|
| rien | coup de poing | le même coup |
| pierre (lourde, sans pointe) | lancer | viser, lancer |
| couteau (court, pointu) | poignarder | viser, lancer |
| lance (longue, pointue) | piquer, à deux mains | viser, lancer |
| arc (ressort) et flèches | tirer | tendre, viser, tirer |

- **Toujours là, six** : manche, courir, sauter, s'accroupir, ramper, attaque, défense, et la roue des poses et des gestes. Dans l'eau et en vol, sauter fait monter et s'accroupir fait descendre. **Seulement quand cela sert** : prendre, boire, cueillir ou poser ; se coucher sur le dos, une fois baissé. S'asseoir est dans la roue. Le sac est en haut, en forme humaine. Vue, posture et aide sont dans un petit menu. Pouvoirs et « quitter le corps » : le Marcheur seul.
- **Viser** : le même pouce tient, glisse pour viser, lâche pour envoyer. La vue se resserre sans se recentrer. En visant on marche lentement, on ne court pas ; se protéger fait renoncer.
- **Les lois** : un objet lourd part moins vite ; la flèche reçoit l'énergie de la corde (un bras d'enfant tend moins, donc tire moins loin) ; tout retombe selon la pesanteur du lieu, l'air freine un peu, l'eau beaucoup. Une pointe s'enfonce selon son énergie et la matière (paille, terre, bois) et rebondit sur la roche.
- Simplifications ⚠️ : le corps compense la chute tout seul vers le point visé ; un seul objet en main (pas encore de sac) ; rien ne s'use ; un projectile rebondit sur les gens, qui prennent peur (les blessures viendront avec la survie) ; lame et corde sans dégâts.

### Dans le monde : entrer dans son corps, le quitter 💡 ✅ (étape 4, validée le 2026-12-23)
- **En arrivant, on est un regard libre** devant le système solaire ; le Marcheur dort sur la Terre. Un seul bouton : « Revenir ». De n'importe où, il ramène au Marcheur et le réveille.
- **Dans son corps** : les mêmes mouvements, boutons et objets que sur le terrain d'essai, sur le vrai relief, dans la vraie eau, entre les vrais arbres, sous la vraie lumière. Pincer (ou la molette) éloigne seulement l'œil, de 1,8 à 9 m.
- **Quitter** : l'œil glisse hors de lui, il s'endort là ; s'il volait, il tombe droit. Les gestes redeviennent ceux de l'exploration, du sol au système solaire. Rien d'autre n'a changé.
- **Arrêter le temps ne l'arrête pas** : c'est lui qui change les règles.
- **Son pouvoir est une force comme une autre** : en vol, une flèche « pouvoir » s'ajoute à son poids ; la somme de ses forces reste exactement son mouvement.
- Les animaux le perçoivent toujours (vue, bruit, odeur). Ce qu'il lance rebondit sur eux, sans blessure, jusqu'à la survie.
- Simplifications ⚠️ : ses objets sont semés une seule fois, là où il est au départ ; en vol, plafond à 3 000 m au-dessus du sol ; un tronc touché ne tremble pas ; les vagues le traversent sans le soulever.

### La survie, étape 1 : prendre forme humaine ✅ (validée le 2026-12-23)
- **Ordre de la survie, accepté le 2026-12-23** : 1. prendre forme humaine ; 2. récolter et porter ; 3. fabriquer et faire du feu ; 4. chasser et se blesser ; 5. creuser et s'abriter (remplacée par l'ordre du §7 quater, proposé).
- **Le passage** : pouvoirs → un corps humain → l'une des neuf personnes. Il perd tout : vol, marche sur l'eau, œil des lois, vue en traits, sortie du corps, et le temps, qui passe à une minute par seconde (une demi-heure par seconde quand il dort).
- **Son corps suit les mêmes lois que les bêtes** (`humain.ts`) : ce qu'il brûle au repos et à l'effort, l'eau qu'il perd, la chair. Les changer avant de se transformer le change aussi.
  - *Chaleur* : ce qu'il produit contre ce que l'air, le vent, la pluie et l'eau emportent. La peau se ferme, puis il frissonne, puis il s'épuise ; au chaud, il sue et perd de l'eau. Ses vêtements comptent, et mouillés ils ne valent presque plus rien. Évanoui sous 30 °C, mort sous 26 °C ou au-dessus de 42,5 °C.
  - *Soif* : sentie à 1,2 % de sa masse, vertige à 5 %, mort à 12 % (quelques jours). *Faim* : quelques semaines. *Sommeil* : fatigué après 15 h, il s'écroule au bout de trois jours.
  - *Souffle* : une minute sous l'eau. *Chute* : une cheville au-dessus de 2,2 m, un os vers 4 m, une fracture ouverte vers 6 m, la mort vers 13 m.
- **Son corps le dit** : il tremble, se serre dans ses bras, souffle de la buée, pâlit, bleuit, rougit, se voûte, ralentit ; ses habits foncent mouillés ; sa vue se ferme par les bords. Le narrateur dit chaque besoin une fois, puis se tait quatre heures.
- **Boire** : le bouton n'apparaît qu'au bord de l'eau ; il s'agenouille et boit dans ses mains. L'eau de mer aggrave la soif.
- **Dormir** : dans un lit (depuis le 2026-12-24, §7 quinquies). Endormi, le bouton du Marcheur apparaît. Il se réveille reposé, ou parce qu'il a froid, soif, ou les poumons dans l'eau.
- **Mourir** : la vue s'éteint, le corps reste au sol (un an au plus), et le Marcheur se relève à sa place.
- Simplifications ⚠️ : l'écart entre le jour et la nuit est fixé à ± 5 °C ; tous les lacs sont doux ; les lions ne l'attaquent pas encore (étape 4) ; il n'est pas malade d'une eau sale ; pas de vieillissement.

### Survie, corrections de l'étape 1 et étape 2 : récolter et porter ✅ (validée le 2026-12-23)
- **Barre de vie et jauges** (demande du fondateur, qui remplace « aucune barre ») : `indices` dans `humain.ts`, `style/jauges.ts`. La vie n'est pas un compteur : c'est la distance à la mort la plus proche (sang, froid, chaud, soif, faim, souffle), réduite par une jambe cassée. Ce qui vient d'être perdu reste un instant en rouge. Eau, faim, repos et chaleur sont toujours là ; le souffle, seulement quand il baisse. Orange sous 40 %, rouge et qui bat sous 20 %.
- **Les bords de la vue** disent ce qu'il ressent : rouge à chaque coup (avec une secousse), sang qui bat quand la vie est basse, givre plié, chaleur, paupières lourdes.
- **Les arbres arrêtent le corps** : vrai bois, vraies branches, à la hauteur où il se trouve (`Verdure.arbres`). Il glisse autour, passe dessous accroupi ou à plat ventre ; les feuilles et le bout des branches de sapin freinent sans arrêter. Les bêtes ont aussi un corps.
- **L'œil ne traverse plus rien** : il part du corps et s'arrête devant le tronc ou le feuillage. Aucun arbre ne s'efface plus.
- **Nouveaux mouvements** (captures) : se mettre à plat ventre et ramper, boiter, se recroqueviller et souffler dans ses mains, manger, cueillir, encaisser un coup.
- **Le sac** (`marcheur/sac.ts`) : trente litres et la moitié de son poids pour un adulte, à proportion pour un enfant. Une matière est une masse, un volume, et une énergie si elle se mange. Le poids ralentit, abaisse le saut, coûte de l'énergie ; au-delà du tiers de sa masse, il ne court plus.
- **Ce que donne la terre** (`univers/recoltes.ts`) : branches mortes, fruits et pierres au pied des arbres, toujours les mêmes sous le même arbre ; ce qui est pris revient après trente jours. Accroupi dans l'herbe, il arrache des fibres, et le pré en a moins.
- **Mourir** laisse le sac près du corps : on peut revenir le reprendre.
- Simplifications ⚠️ : les fruits ne dépendent ni de la saison ni de l'espèce, et ne pourrissent pas ; les arbres ne portent pas encore ces fruits sur leurs branches ; seule la pierre se sort du sac en main ; le bâton, le couteau, la lance et l'arc ne vont pas dans le sac.
- **Mouvements encore à intégrer** (le fondateur le rappelle : il y en a « toujours pleins ») : s'effondrer en mourant, grimper, se hisser, rouler, esquiver, creuser, porter à deux bras, pousser et tirer, aider quelqu'un à se relever, planter.

### Survie, étape 3 : fabriquer et faire du feu ✅ (validée le 2026-12-23)
- **Fabriquer, sans grille ni recette à apprendre** (`marcheur/fabrique.ts`) : on choisit dans le sac une, deux ou trois choses ; si elles vont ensemble, **un seul bouton** apparaît, avec le dessin de ce qu'il donnera ; sinon une phrase dit ce qui manque. Ses mains font le geste. Pierre et pierre : des éclats et une pierre taillée ; branche et éclat : un bâton ; fibres : une corde ; éclat et corde : un couteau ; bâton, éclat, corde : une lance ; bâton, pierre taillée, corde : une hache ; branche verte et corde : un arc ; bâton, éclat, fibre : des flèches.
- **La dureté de la pierre décide** : trop tendre, elle s'émiette et coupe mal. Chaque choc use ce que l'on tient, selon ce qu'il touche ; un jour il casse, et le manche resert. Plus aucune arme toute faite ne traîne dans le monde.
- **La hache abat** (`univers/bucheron.ts`) : le nombre de coups vient de l'épaisseur du tronc et du tranchant ; l'entaille s'ouvre, l'arbre bascule comme un pendule renversé, à l'opposé, et laisse une souche, des bûches et des branches vertes, encore pleines d'eau. Un autre a pris sa place trente ans plus tard.
- **Le feu** (`univers/feu.ts`) : rien n'y est « allumé » ou « éteint ». On compte la chaleur gagnée et perdue ; il faut du bois, de l'air et de la chaleur. Frotter deux bois les chauffe (340 °C pour rougir) ; bois humide, pluie ou bras épuisés : on n'y arrive pas, et la raison est dite. Puis fibres, souffle, flammes, braises, cendre. Un foyer brûle à l'heure du monde, une minute par seconde.
- **Il se propage** : l'herbe sèche prend, le front court avec le vent et monte les pentes ; eau, sol nu, herbe verte ou clairsemée l'arrêtent ; un arbre prend si la flamme dure à son pied. L'herbe noircit et repousse, l'arbre reste noir. Calculé jusqu'à 60 m du corps mené, 220 cases à la fois au plus.
- **Sur lui** : il réchauffe, sèche, éclaire la nuit ; trop près, il brûle (dose thermique : puissance reçue à la puissance 4/3, par le temps), la vie et la force baissent, la peau se marque, et l'on en meurt. Rien de cela n'est montré sur un enfant.
- **Les bêtes** le perçoivent par leurs sens, comme un être à craindre, et fuient.
- **La loi se change** : « oxygène dans l'air » (21 %). Sous 15 %, plus une flamme ; au-delà, tout brûle plus vite. En Axiome (pouvoir du Marcheur), l'air froid arrive au ras du sol et la chaleur monte, en traits fins.
- Simplifications ⚠️ : pas de fumée qui étouffe, ni de feu de cime d'un arbre à l'autre sans herbe, ni de vêtement qui prend feu ; les bêtes fuient mais ne brûlent pas encore ; le bois vert ne sèche pas dans le sac ; un feu loin du corps mené s'arrête ; le narrateur prévient avant d'allumer dans l'herbe sèche, il n'empêche rien.
- **Pour la suite** : charbon, argile, cuivre et fer (la chimie).

### Aller ailleurs 💡 (à valider)
- Un pouvoir du Marcheur (roue des pouvoirs, dessin du globe ; touche J) : le regard s'élève au-dessus de la Terre, son corps s'endort, et **l'endroit que l'on touche devient le sien**. On peut se rapprocher d'abord pour choisir finement. Toucher les gazelles fait arriver à cinquante mètres d'elles, sous le vent. Sur la mer, il est debout sur l'eau. « Revenir » annule.
- Humain, on n'a aucun pouvoir : il faut redevenir le Marcheur (dormir ou mourir).

### Survie, étape 4 : chasser et se blesser 💡 (à valider)
- **Toucher** (`univers/gibier.ts`) : pas de points de dégâts. Ce que porte l'arme (½ m v², sa pointe, son tranchant, sa largeur) décide de la profondeur ; l'endroit du corps décide du reste. Derrière l'épaule, une flèche couche une gazelle en peu de temps ; dans la croupe, elle fuit longtemps et boite ; une pierre meurtrit sans ouvrir, mais brise un crâne léger. Le trait reste planté et suit la bête ; on le reprend sur son corps.
- **Suivre** : elle fuit, son troupeau aussi ; elle laisse des gouttes de sang, et c'est cette piste que l'on suit. Le sang descend sur son pelage selon ce qu'elle en a perdu. Sa mort est comptée dans son troupeau, qui la remplacera, ou pas.
- **Dépecer** : il faut une lame, en main ou dans le sac. Un demi-kilo par morceau, trois à la fois, pris sur la chair du corps : elle s'épuise, et les lions la mangent aussi. La première fois viennent la peau (coupée, elle donne des liens) et un tendon.
- **Cuire** (`univers/cuisson.ts`) : le morceau sur une baguette au bord du foyer reçoit la chaleur du feu ; tant qu'il a de l'eau, il reste sous cent degrés ; cuit vers soixante, il noircit s'il sèche. Sa couleur dit où il en est. Crue, la viande nourrit moins : 1,5 MJ contre 2,35.
- **Être chassé** (`univers/homme.ts`) : pour un lion, l'humain est un corps parmi les autres. Il ne l'attaque qu'avec une vraie faim, plus vite s'il fait sombre, jamais près d'un feu en flammes ; il l'approche tapi, et se fige tant qu'on le regarde. Il saute, griffe, serre la gorge : l'air manque en une vingtaine de secondes. Une lame qui entre, ou plusieurs coups, le font lâcher. Les lions ne viennent que si on les a appelés.
- **Se soigner** : une plaie saigne là où elle est ; des fibres ou une corde serrées arrêtent le sang, qui met des jours à se refaire.
- Rien de cela n'arrive à un enfant : aucun lion ne l'attaque, aucune plaie ne se montre.
- Corrigé en route : l'arc se détendait une image avant le départ du trait, qui partait deux fois et demie trop lentement.
- Simplifications ⚠️ : la viande ne pourrit pas et ne rend pas malade ; le corps d'un lion ou d'une gazelle blessée garde sa pose de marche ; un lion ne mange pas l'humain mort ; les autres bêtes (criquet, abeille, poisson) ne se chassent pas ; les chiffres de résistance de la chair sont des ordres de grandeur.

### La prise en main ✅ (validée sur `marcheur.html`, la même dans le monde)
Au doigt : des ronds avec un dessin, sans mot. Le dessin est tracé depuis la vraie pose du corps (`pictos.ts`) : le bouton montre ce que le personnage va faire, et change quand son effet change. Manche toujours visible à gauche ; arc du pouce à droite.

| Geste | Clavier et souris | Doigt |
|---|---|---|
| Marcher, reculer | Z Q S D | manche, à gauche |
| Courir | Maj | manche à fond, ou rond « course » |
| Regarder | glisser, ou souris confiée d'un clic | glisser à droite |
| Regarder autour sans tourner le corps | Alt tenu | rond « regarder autour », tenu et glissé |
| Changer de vue (derrière lui, par ses yeux) | V | rond « œil » |
| Sauter ; encore : voler (Marcheur) | Espace | grand rond, dans le coin droit |
| S'accroupir, plonger, descendre | C | rond « s'accroupir » |
| Ramper, se relever | N | rond « ramper » |
| Ouvrir le sac (humain) | I | rond « sac », en haut |
| Prendre ou ranger ce que l'on garde à portée de main | 1 à 4 | ronds en haut, au milieu |
| Dormir | E, près d'un lit | rond « lit », près d'un lit |
| Régler la sensibilité, la distance et l'épaule | petit menu | petit menu, rond « réglages » |
| Les gestes (saluer, danser…) | P | rond, si quelqu'un est près, ou petit menu |
| Prendre, poser | E | rond (seulement si un objet est à portée ou en main) |
| Attaquer selon l'objet ; viser | F ou clic ; tenu | rond ; tenu, glissé |
| Se protéger | A ou clic droit (tenu) | rond (tenu) |
| 1re ou 3e personne | V | petit menu, en haut |
| Quitter le corps, y revenir | R | rond, en haut |
| Changer la pesanteur ; pouvoirs | G ; T | rond, puis roue des pouvoirs |

- Le corps tourne vers où il va ; le regard ne tourne jamais seul (sauf en quittant le corps : il s'élève et montre le Marcheur qui tombe, puis retrouve son inclinaison au retour).
- L'humain subit : souffle (25 s de course), nage, saut de 32 cm, pas de vol. Le Marcheur s'en libère : vol, marche sur l'eau, aucune fatigue.
- L'élan du saut est constant : sous la pesanteur de la Lune, on saute six fois plus haut.
- **Décidé (2026-12-23)** : en survie, on ne redevient le Marcheur **qu'en dormant ou en mourant**. Sur le terrain d'essai, le bouton reste toujours là.

### Difficultés connues ⚠️
- Le sol est aujourd'hui une surface : creuser des galeries demande un volume, seulement là où l'on creuse.
- Des humains crédibles sont la partie la plus incertaine ; ils suivront des règles lisibles, pas un vrai esprit.
- Creuser, les objets et les humains devront rester fluides sur téléphone.

## 7 ter. Les ateliers et la construction (demande du fondateur, 2026-12-23, notée à sa demande)

### Ce que le fondateur a demandé ✅
- Beaucoup d'ateliers, « comme dans la vraie vie », **eux-mêmes construits avec des matières** : un atelier de base pour les objets fréquents, une forge pour le métal (plus difficile, il faut des ressources précises), un laboratoire d'expériences, et d'autres.
- **Un atelier pour construire n'importe quelle infrastructure** : bâtiments, ponts. Pièce par pièce, et « la physique ne trahit pas » : sans équilibre, tout s'effondre.
- Pour les bâtiments, un outil complet et assisté dans l'esprit d'Archicad : murs et types de murs, hauteurs, dessin en 2D et en 3D, pose sur le site, adaptation automatique au terrain.
- Pour toute autre forme (un tabouret, par exemple) : dessiner en 2D avec de simples bâtons, assembler en 3D, poser où l'on veut.
- Un atelier d'armement : armes blanches, armes à distance, fusils.
- Inventaire inspiré de ses deux images : fond sombre et transparent, grille à gauche, fiche au centre, objet en grand à droite.

### Ce qui est proposé 💡
- **Un atelier permet des gestes, il n'ouvre pas une liste** : chauffer jusqu'à tant de degrés, battre, scier, percer, mélanger. Ce que l'on peut y faire découle des matières et de ces gestes.

| Atelier | Ce qu'il faut pour le bâtir | Ce qu'il permet |
|---|---|---|
| Établi | bois, corde, pierre taillée | outils, manches, pièces simples |
| Table de dessin | établi, planches, peau | dessiner objets et bâtiments |
| Charpente | établi, outils tranchants | poutres, planches, assemblages |
| Peaux et tissage | bois, corde | cuir, étoffes, soufflet |
| Four de potier | argile, pierres | poterie, briques, charbon de bois |
| Taille de pierre | outils durs, four à chaux | blocs, mortier |
| Forge | briques, charbon, soufflet, enclume (d'abord une pierre dure), minerai | cuivre, puis fer |
| Laboratoire | verre, métal, poterie | mélanges, réactions, expériences |
| Armurerie | forge et charpente | armes blanches et à distance |
| Mécanique | métal, bois | roues, poulies, engrenages, moulins |

- **Formes libres** : barres, plaques et profils, avec matière et épaisseur, assemblés en 3D. **Bâtiments** : plan 2D et vue 3D liés, cotes, aimantation ; murs, portes, fenêtres, dalles, poteaux, toits, escaliers, étages ; fondations qui suivent la pente ; quantités calculées.
- **Le chantier** : le plan apparaît en transparence sur le terrain ; l'humain apporte les matières et monte pièce par pièce ; le Marcheur peut tout poser d'un coup (essais).
- **La statique** : chaque pièce et chaque assemblage a un poids et une résistance ; les charges sont suivies jusqu'au sol ; ce qui cède reporte sa charge sur ses voisines, jusqu'à l'effondrement. Vrai aussi pendant le chantier : il faut des étais. L'assistant prévient, il n'empêche pas.
- **Armes** : la forme et la matière décident ; les blessures suivent `gibier.ts`. Le fusil demande la forge et le laboratoire ; un canon trop mince éclate. Poudre et explosifs sont décrits par leur énergie, jamais par une recette réelle.
- **Inventaire** : catégories dessinées et grille à gauche, fiche (nom, usage, jauges) au centre, objet en origami que l'on tourne à droite, emplacements rapides en bas, monde flou derrière.
- Limites ⚠️ : l'essentiel d'Archicad, pas tout ; pas de sculpture libre au début ; taille maximale d'une structure à mesurer sur téléphone.

### Construit : l'établi, le coffre et l'inventaire ✅ (validés le 2026-12-23)
- **L'établi** : 4 bâtons taillés, 2 cordes, 3 bûches. À genoux, l'humain pose une pièce après l'autre ; ce qui manque se rapporte en plusieurs voyages. Chaque pied prend la longueur que demande le terrain, le plateau reste plat ; refusé dans l'eau, sur une pente trop forte, contre un arbre ou près d'un feu.
- **Ce qu'il permet** : fendre une bûche en planches, polir une pierre, ajuster un manche (l'outil tient plus longtemps), affûter un outil émoussé. Rien de tout cela à mains nues.
- **Le coffre** : 10 planches, 2 cordes ; 50 litres.
- **L'inventaire** : catégories et grille à gauche, fiche au centre (usage et jauges tirés des propriétés de la matière), objet en origami que l'on tourne à droite, charge en bas. Il propose seulement ce que le contenu du sac permet vraiment. Quatre places à portée de main, aussi pendant le jeu.
- Limites ⚠️ : on ne démonte pas un ouvrage et il ne brûle pas encore ; rien n'est gardé si l'on recharge la page (comme les feux) ; le flou derrière l'inventaire est réservé à l'ordinateur.

### Construit : les formes libres et l'effondrement ✅ (2026-12-23, validé)
- **La table de dessin** : à l'établi pour un humain, partout pour le Marcheur. Face, profil, dessus et volume ; bâton, bûche, plancher, corde, gomme ; « deux côtés » dessine le jumeau ; annuler ; largeur en centimètres. La fiche compte les matières (chutes de bois comprises) et dit ce que la forme porte à son pire endroit. « Essayer » pose des pierres jusqu'à la rupture.
- **Le chantier** : le plan suit le regard, en traits fins sur le vrai sol ; les pieds s'allongent selon la pente. L'humain monte ce qu'il a, en plusieurs voyages, avec des étais ; la dernière pièce liée, il les ôte.
- **La statique** : chaque bois est une poutre, chaque lien de corde un ressort qui glisse puis s'arrache ; le poids agit sur la forme déjà penchée, d'où le flambement. Une corde ne fait que tirer. 📏 Comparé aux formules connues : Euler, F L / 4, F L³ / 48 E I. Une rupture reporte la charge sur les voisines, une à une ; ce que plus rien ne tient tombe, avec ce qu'il portait.
- 📏 Tabouret : 170 kg. Pont de 2,8 m : 370 kg annoncés, 414 kg à l'essai ; sans ses diagonales, il se couche sous un homme.
- Un tabouret sert de siège (adulte ou enfant qui s'y hisse) ; s'il cède, on se retrouve par terre. Une hache coupe une barre. Les morceaux se ramassent.
- Limites ⚠️ : bois et corde seulement ; pas de forme courbe ni sculptée ; le sol porte tout (jusqu'à l'étape 5) ; les étais sont dessinés, pas calculés ; un morceau qui tombe ne blesse pas ; deux ouvrages ne s'appuient pas l'un sur l'autre ; seul le dernier plan est gardé si l'on recharge la page. Fluidité sur un vrai téléphone non mesurée.

## 7 quater. Le sous-sol : creuser, faire sauter, extraire (demande du fondateur, 2026-12-23)

### Ce que le fondateur a demandé ✅
- Le monde se détériore selon la physique : un sol tendre se creuse à la pioche ; la roche résiste et use vite la pioche ; une mine fait sauter un sol très dur, abîme une montagne, ouvre un tunnel. Il faut donc un vrai relief, en volume.
- Le noyau de la Terre, ses lois, et **les vraies couches** : avec une machine assez puissante, on doit pouvoir creuser jusqu'en bas.
- Les matières premières (pétrole, or, diamant, bauxite et autres) ; avec les bonnes expériences on en tire du carburant, de l'aluminium, etc.

### Ce qui existe ✅
- Les altitudes sont réelles (ETOPO 2022, tous les 5,5 km), avec un détail calculé en dessous. Mais le sol est une **surface** : rien dessous, ni surplomb ni galerie. La pesanteur vient de la masse de la Terre ; la croûte remonte quand l'érosion l'allège.

### Ce qui est proposé 💡
- **Un volume calculé à la demande** : une fonction pure dit, pour tout lieu et toute profondeur, la matière, la température et la pression. Rien n'est stocké tant que l'on n'y touche pas ; seul ce qui est creusé est gardé, en petites cellules près de soi, plus grosses pour une explosion.
- **Creuser** : chaque coup apporte une énergie ; la matière en demande plus ou moins par volume arraché. Terre et sable tout de suite, calcaire lentement, granite presque pas à la main. L'outil s'use selon l'écart de dureté. La matière sortie existe : elle se porte, s'entasse, remblaie. La masse est conservée.
- **Tenir** : le sable s'éboule à sa pente, l'argile tient puis glisse mouillée, la roche porte un plafond selon sa largeur et ses fissures ; au-delà, étais ou effondrement. Sous la nappe, l'eau entre. Même calcul que les structures du §7 ter.
- **Faire sauter** : l'énergie se répartit avec la distance ; la roche proche est broyée, plus loin fissurée, au-delà elle tremble. Enfouie, la charge arrache bien plus que posée. Projections, souffle, éboulement du versant, bêtes en fuite.
- **Les couches** (valeurs réelles arrondies) :

| Couche | Jusqu'à | Ce que l'on y trouve |
|---|---|---|
| Sol et roche altérée | quelques mètres à dizaines de mètres | terre, sable, argile, bauxite sous les tropiques |
| Croûte | 35 km sous les continents, 7 km sous l'océan | roches, minerais, charbon, pétrole ; + 25 à 30 °C par km |
| Manteau | 2 890 km | roche dense, solide mais qui flue ; naissance du diamant vers 150 km |
| Noyau liquide | 5 150 km | fer et nickel fondus, plus de 4 000 °C ; le champ magnétique |
| Graine | 6 371 km | fer solide, environ 5 000 à 6 000 °C, 3,6 millions d'atmosphères, pesanteur nulle au centre |

- **Descendre jusqu'en bas** : possible si la machine tient. Le vrai record est de 12,3 km, à 180 °C. Plus bas la roche flue et referme le trou, l'air s'y tasse, tout outil fond : il faut refroidir, tenir la paroi, évacuer. L'humain ne le peut pas sans machine ; le Marcheur, qui change les lois, y va dès que les couches existent.
- **Ce qui découle du noyau** : le champ magnétique (boussole, bouclier contre le vent solaire, aurores), la chaleur interne (volcans, sources chaudes), la dérive des plaques. L'arrêter éteint le champ ; les effets sur l'air prennent des millions d'années.
- **Les richesses ont une cause** : or des veines d'eau chaude, puis sable des rivières ; diamant remonté par de rares cheminées sous les plus vieux continents ; bauxite là où des millions d'années de pluie chaude lessivent la roche ; pétrole de vase marine enfouie à 2 à 4 km, chauffée, retenue sous une roche étanche ; charbon des forêts de marais enfouies ; cuivre au-dessus d'anciens magmas ; fer des mers très anciennes. Les grandes régions suivent une vraie carte géologique ⚠️ (source et licence à trouver) ; le détail est calculé.
- **Transformer** : minerai de cuivre ou de fer + charbon + soufflet → métal ; pétrole chauffé en colonne → essence, kérosène, gazole, bitume ; bauxite → alumine → aluminium, avec énormément d'électricité, donc après la dynamo ; diamant → têtes de forage. Masse et énergie conservées.
- **Machines** : pioche de pierre, pioche de métal, mine, foreuse, tunnelier ; chacune se définit par sa puissance, la dureté de sa tête, la chaleur supportée.
- Limites ⚠️ : la frontière entre sol creusé et sol normal, sans trou visible, est la partie la plus difficile ; l'eau dans les galeries sera simplifiée ; couches, dureté et gisements sont des ordres de grandeur ; les plaques ne bougeront pas sous les yeux ; fluidité à mesurer sur téléphone.

### L'ordre ✅ (validé par le fondateur le 2026-12-23 ; remplace l'étape 5 « creuser et s'abriter »)
1. L'établi et le nouvel inventaire (✅ validé le 2026-12-23). 2. Les formes libres et l'effondrement (tabouret, puis pont) (✅ validé le 2026-12-23). 3. Le sous-sol en volume : couches, creuser, éboulements (✅ validé le 2026-12-24). 4. Argile, minerais, four et forge (✅ validé le 2026-12-24). 5. Les bâtiments, sur un sol qui porte plus ou moins (✅ validé le 2026-12-24). 6. Laboratoire et armurerie (✅ validés le 2026-12-24), puis armes à feu et explosions (🔨 construites le 2026-12-24, à valider). 7. Pétrole, électricité, aluminium, machines, et la descente vers le noyau.

### Construit : le sous-sol en volume ✅ (validé le 2026-12-24)
- **Les couches** : une fonction donne la matière à toute profondeur. Le sol dépend de la pluie, de la chaleur, de la pente et des plantes ; la roche dessous vient de la carte mondiale GLiM (CC BY 3.0). Plus bas, le modèle PREM : 📏 la masse des couches redonne celle de la Terre, la pesanteur est nulle au centre, la pression y dépasse 360 milliards de pascals. L'épaisseur de la croûte est calculée par flottaison, faute de carte à licence claire.
- **Creuser** : un coup apporte 60 J ; ⚠️ il en vaut trente, seule triche de temps, écrite dans `objets.ts` (`HATE`). La part utile vient de la pointe, du poids et du manche. La terre s'ouvre, le grès presque pas, et la pioche s'use sur lui. La terre remuée prend un quart de place en plus, s'entasse à sa pente, se porte et se reverse.
- **Tenir** : hauteur de paroi droite et largeur de voûte viennent de la cohésion, de l'angle de frottement et de la pesanteur ; la pluie affaiblit. La voûte s'effrite, le narrateur prévient, puis elle tombe et blesse. 📏 Des étais de bûches et de planches portent 5 tonnes de terre ; ôtés, la voûte tombe.
- **Le corps** : il descend, se baisse seul sous une voûte basse, ne traverse pas la paroi. Au fond, ni soleil, ni pluie, ni vent, et la même chaleur jour et nuit. L'eau entre sous la nappe.
- **Le Marcheur** : un pouvoir fait naître une pioche qui ouvre tout ; la matière disparaît.
- **Limites** ⚠️ : les fouilles s'effacent quand on recharge la page, comme les formes ; on ne creuse ni sous l'eau, ni contre un tronc, ni sous un ouvrage ; pas encore de torche à porter, une galerie profonde est noire ; les couches d'un chantier sont celles de son premier coup ; les bêtes ne savent pas encore éviter un trou ; la fluidité n'est mesurée que sur ordinateur.

### Construit : argile, minerais, four et forge ✅ (validé le 2026-12-24)
- **Les filons** : la roche de la carte GLiM dit ce qu'elle peut porter (cuivre près des volcans, étain et or au bord des granites, fer et houille dans les vieux dépôts) ; ⚠️ la place et la taille de chaque filon sont calculées, bien plus denses que dans la nature, et ce ne sont pas de vraies mines. Lame dressée ou couche à plat, il traverse la roche ; des morceaux affleurent et le trahissent.
- **Le four** : à chaque instant, chaleur du feu moins fumées, murs et lueur. 📏 Au bois, environ 800 °C ; au charbon, 1 030 ; au charbon et au soufflet, 1 330. Sous 15 % d'oxygène il s'éteint. Pressée, l'argile mouillée éclate. Le bois enfermé devient charbon.
- **Le métal** : le charbon prend l'oxygène du minerai. 📏 Le cuivre coule à 1 085 °C ; l'étain, l'or, le bronze (neuf parts pour une) ; le fer reste une loupe à battre rouge. La masse se conserve, scories et fumées comprises.
- **La forge** : foyer de briques, soufflet à terre, enclume de pierre. Un lingot fait un couteau ou une lance, deux une hache ou une pioche : c'est la main qui choisit. Le fer entre dans la roche, la pierre s'y brise.
- **Le pot** : deux litres d'eau à emporter.
- **Le Marcheur** : un pouvoir fait naître établi, four, forge et coffre garni, l'un après l'autre.
- **Limites** ⚠️ : une minute devant le four vaut une heure, comme le reste de la vie humaine ; le métal chauffe d'un coup dans la forge ; le même filon garde ses morceaux ramassés, mais tout s'efface quand on recharge ; un enfant ne forge pas ; pas encore de moule, ni de vase pour cuisiner ; ni diamant, ni bauxite, ni pétrole (étape 7).

### Construit : les bâtiments ✅ (2026-12-24)
- **La table de l'architecte** : plan coté et vue 3D liés ; pièce, mur, porte, fenêtre, plancher ou terrasse, toit, escalier, gomme ; aimant sur les angles et la grille ; trois niveaux, dont le haut recopie les murs du bas ; matière, épaisseur, hauteur d'étage, semelle ; trois exemples. Elle compte la matière en kilos, dit ce qui ne tiendrait pas, et prévient sans empêcher. « Essayer » fait monter le vent jusqu'à ce qu'elle cède.
- **Sur le site** : le plan apparaît en traits devant soi, à sa vraie place ; un soubassement de pierre rattrape la pente (📏 vu sur 18 %, plus d'un mètre), des marches viennent devant la porte.
- **Ce qui tient** : chaque mur est découpé en pans de 50 cm. Poids qui descend, écrasement, flambement, renversement par le vent ou la poussée d'un toit, linteau, flèche et rupture des poutres. Rien n'est réglé pour une forme.
- **Le sol porte** : formule de Terzaghi (📏 comparée à ses facteurs connus), avec la nappe et la pluie. Une semelle trop étroite sur l'argile mouillée s'enfonce, le mur se fend. C'est une loi du recueil (« portance »), lisible par l'œil des lois.
- **Ça s'effondre** : ôter un mur au pic, creuser dessous, un vent trop fort. Le pan bascule autour de son pied, emporte ce qu'il portait ; les gravats s'entassent, barrent le passage, blessent, et se ramassent.
- **L'humain** : il lui faut un établi pour tracer. La matière vient de son sac, d'un coffre ou d'un tas de terre proche ; il monte assise par assise, et l'échafaudage ne part qu'à la fin. Le Marcheur bâtit d'un coup.
- **Vivre dedans** : on entre par la porte, on monte à l'étage, on est à l'abri de la pluie, du vent et du soleil ; il y fait sombre.
- **Limites** ⚠️ : tout s'efface quand on recharge (le dessin sur la table, lui, est gardé) ; un humain porte 160 kg par geste, seule triche de temps ; le bâtiment entier ne penche pas d'un bloc ; il ne brûle pas ; on ne marche pas sur un toit en pente ; la tranchée des fondations ne se voit pas creusée ; portes et fenêtres sont des ouvertures, sans battant ni vitre ; les ponts restent à la table des formes libres.

### Construit : le laboratoire et l'armurerie ✅ (validé le 2026-12-24)
- **Le verre, la cendre, l'acier** : un feu laisse sa cendre, on la prend. Sable et cendre fondent ensemble au soufflet (1 150 °C) ; le sable seul, jamais. Le fer gardé dans la braise prend du carbone et devient de l'acier.
- **Le laboratoire** : une fiole, une flamme, et ce que l'on porte. Rien n'est une liste de recettes : on verse, on chauffe, on regarde. 📏 L'eau bout quand sa vapeur pousse autant que l'air (98 °C à 630 m) ; l'eau de mer laisse 35 g de sel par litre et rend de l'eau douce ; un acide dissout la malachite et bleuit ; le fer se couvre de cuivre ; l'hydrogène claque ; fer et cuivre dans une eau acide donnent un demi-volt. La masse se conserve. Un cahier garde chaque fait vu, avec son équation.
- **L'armurerie** : on dessine l'arme à sa vraie taille. Poids, équilibre, vitesse, énergie du coup et profondeur dans la chair viennent de la forme et du métal ; la lame se tord, le manche ou l'arc casse si on les fait trop minces. Une hache dont on efface le fil n'est plus qu'une masse. « Essayer » montre le coup. L'arme se bat ensuite à la forge chaude ; la trempe durcit l'acier. Le Marcheur la fait naître dans sa main.
- **Dans le recueil** : l'ébullition et les électrons ; « l'eau bout ici à » dépend de l'altitude et de la pesanteur.
- **Limites** ⚠️ : la fiole et l'atelier s'effacent quand on recharge (le dessin de l'arme et le cahier, eux, sont gardés) ; une seule fiole par laboratoire ; la forge bat une arme en un seul geste ; pas encore d'armure, ni de fourreau ; les armes à feu et les explosions font l'objet de la section suivante.

### Construit : les armes à feu et les explosions 🔨 (à valider)
- **Une matière inventée** : la pierre d'orage, bleue, dort en filons dans la roche. Rien ici n'est une recette réelle : une arme et une charge ne sont connues que par leur énergie.
- **Les armes** : pistolet, fusil, mitraillette, tromblon. Vitesse de la balle, recul, dispersion et usure viennent de l'énergie, des masses et du métal. 📏 Un canon de bronze éclate après une dizaine de coups de fusil ; l'acier tient. La balle vole vraiment : elle tombe, l'air la freine, elle s'arrête dans ce qu'elle touche. Les blessures suivent la loi des griffes et des flèches ; aucun point de vie.
- **La charge** : lancée, sa mèche brûle deux secondes et demie. L'énergie s'étale avec la distance ; sans air, il n'en reste presque rien. Elle creuse un cratère dont la terre retombe en couronne, couche les arbres, charge les murs et les structures (qui cèdent ou non par leur propre calcul), met le feu à l'herbe, fait fuir les bêtes ; un mur ou un talus abrite. On voit l'éclair avant de sentir le choc. Une charge en allume une autre.
- **Les obtenir** : le Marcheur les fait naître (deux pouvoirs). L'humain cherche l'orage : orage et métal font des balles, trois pierres et une corde une charge, métal, planche et orage une arme à la forge chaude.
- **Retouches du 2026-12-24** : les quatre armes du Marcheur se choisissent d'un appui en haut de l'écran (ou 1 à 4) ; l'œil s'écarte quand une arme longue est épaulée, moins sur un écran étroit ; la fumée se replie près de l'œil ; un mur soufflé se dit soufflé ; premiers sons du monde (coup, explosion qui arrive après l'éclair, rechargement), calculés sans fichier, muets sans air, que l'on coupe dans le menu.
- **Limites** ⚠️ : le reste du monde (pas, vent, bêtes) est encore muet ; aucun autre humain à qui se mesurer ; pas de lunette ; tout s'efface quand on recharge.

## 7 quinquies. Refaire le corps, la vue et les armes (demandé par le fondateur le 2026-12-24, avant l'étape 7)

**Méthode** ✅ : chaque morceau se montre d'abord dans un **artefact** (une page à essayer), se corrige là, puis entre dans le monde une fois validé.

### Partie 1 : le corps à main libre
- ✅ **Validé au sixième essai** (2026-12-24, `personnage.html`), puis **entré dans le monde** et sur le terrain d'essai : une seule conduite partout, l'ancienne est retirée. Les réglages (sensibilité, distance, épaule) sont dans le petit menu et se gardent d'une visite à l'autre.
- ✅ Retour du fondateur sur le premier essai : la marche, la course, le départ et le ralentissement lui plaisent, on les garde. **Reculer est indispensable.** À revoir : baissé, à plat ventre, l'élan vers la course, le manche, les deux vues, l'accord entre la vue et le corps.
- **Le corps fait face au regard** et va dans toutes les directions (devant, de côté, en arrière), au pas et en courant ; immobile, la tête suit d'abord, puis les pieds se retournent.
- **Regarder autour** : un bouton tenu et glissé (Alt au clavier) tourne l'œil sans tourner le corps, jusque derrière lui ; relâché, la vue revient devant. La tête suit autant qu'un cou le permet.
- **Le manche** : dans le cercle, on marche toujours ; passé le bord, on court aussitôt. Zéro à 4 m/s en moins d'une demi-seconde.
- **Baissé** et de côté, à reculons : captures de vraies personnes (100STYLE). À plat ventre et en rampant : voir le cinquième essai, plus bas.
- **Les vues** : de derrière, l'œil tient à la hauteur des épaules, prend du champ dans la course, se rapproche baissé, ne passe jamais sous la taille ; par ses yeux, image stable, léger balancement du pas, on voit sa poitrine et ses mains.
- ✅ Retours du fondateur sur le deuxième essai, appliqués dans le troisième :
  - **Reculer est lent**, même en demandant la course (1,35 m/s au plus) ; de côté et baissé aussi, chaque pas garde la cadence de la personne filmée, jamais en accéléré.
  - **Baissé, passer le bord du manche presse un peu le pas** ; on ne se relève que si on le demande.
  - **La distance de l'œil est celle que le joueur a choisie** : la course l'éloigne un peu, l'arrêt la rend. En jouant, aucun doigt posé par hasard ne la change ; deux doigts à droite, à l'arrêt, ou la molette, la règlent et elle est gardée.
  - **Par ses yeux, on ne voit ni sa tête ni l'intérieur de son corps** : la tête n'est pas dessinée, le col est fermé, et le corps s'efface le temps que l'œil le traverse ; l'ombre reste entière.
  - **En course, les bras équilibrent les jambes** : la main passe devant la poitrine, puis derrière.
  - **L'œil libre** : 120 pixels font le demi-tour, sans butée, au même rapport d'un bout à l'autre.
- ✅ Retours sur le troisième essai (« très bon travail »), appliqués dans le quatrième : **reculer de biais** va à l'allure du recul, plus à celle de la course de côté ; **baissé, il regarde devant lui** et sa tête accompagne la vue vers le haut et vers le bas.
- ✅ Le manche est trop sensible : zone morte, marche lente puis rapide selon la poussée ; la course se demande vraiment (passer le bord, ou son bouton).
- ✅ Mouvements, vue et prise en main à reprendre en profondeur ; squelette et apparence peuvent changer s'il le faut.
- ✅ **La position assise est retirée**, comme le bouton « se coucher sur le dos ».
- ✅ **Dormir se fait dans un lit**, sur le principe de Minecraft : on le fabrique, on le pose, on y dort, on se réveille au matin. Construit, 💡 à valider :
  - *Le fabriquer* : six bâtons taillés, deux cordes, six poignées de fibres, posés pièce par pièce, sans établi. Un cadre sur pieds, une corde tendue en zigzag, de la paille, un oreiller.
  - *S'y coucher* : le rond « lit » apparaît à côté. Il contourne le lit, lui tourne le dos, s'assoit au bord, pivote et pose la tête sur l'oreiller. Toucher au manche annule.
  - *La nuit file* (une demi-heure par seconde), et il se réveille au jour, reposé, sauf si le froid, la soif ou un coup le réveille avant. Il se relève par où il est venu.
  - *La paille garde la chaleur* : elle compte dans le bilan du corps, comme un vêtement.
  - ⚠️ Simplifications : le lit, comme les autres ouvrages, n'est pas gardé quand on recharge la page ; on y dort seul ; il ne se démonte pas encore.
- 💡 Moins de boutons : seulement ceux qui servent sur le moment. Boire garde le genou à terre.

### Partie 2 : mener une arme
- ✅ Gestes militaires, debout et accroupi : tenue, visée, recharge, dans l'esprit d'un FPS. Sources libres seulement (Quaternius, CMU ; pas Mixamo, dont les fichiers ne se redistribuent pas).
- **Le personnage armé, deuxième essai : les armes courtes** (artefact, à valider). Le fondateur a refusé le premier (« ses mouvements ne sont pas du tout naturels… avec le pistolet ses bras sont complètement tordus ») et demandé du réalisme dans tout, étape par étape. Ici le pistolet et le barillet ; les longues suivent.
- **Le personnage armé, troisième essai : les armes courtes** (artefact, à valider). Le fondateur a refusé le deuxième (doigts qui ne ressemblent pas à des doigts, épaule et dos déformés en visée, main tordue, recharge peu réaliste, vue par ses yeux « nulle ») et insisté sur les données. Ce qui change :
  - **Les mains** viennent de la peau fine de MakeHuman : phalanges, jointures et ongles, sur tous les corps ; l'épaule ne se vrille plus quand le bras tourne.
  - **Les gestes des mains** viennent de deux animations faites pour ça (DJMaesen, CC BY) : recul, chargeur qui sort, main à la ceinture, chargeur neuf, culasse tirée ; barillet qui bascule, étuis qui tombent, cartouches remises une par une, seulement celles qui manquent. Recharger un pistolet encore chargé est plus court : on ne tire pas la culasse. Chargeur vide, elle reste ouverte.
  - **Le corps** suit : buste face à la cible, bras presque tendus, épaules qui s'avancent avec eux ; chaque coude se met où le poignet et l'avant-bras forcent le moins.
  - **Par ses yeux** : l'arme en bas à droite, les deux mains visibles, la mire devant l'œil quand il vise, toute la recharge sous les yeux.
  - *Ce qui était faux* : l'arme était posée dans l'air, puis un calcul tordait les bras pour l'atteindre. Maintenant les bras restent ceux de la capture, l'arme est dans la main droite, et le calcul ne règle que les derniers centimètres. L'arme était aussi deux centimètres trop bas sous le corps.
  - *La prise* : chaque doigt se ferme jusqu'à toucher la poignée ; la gauche enveloppe la droite ; l'index reste le long de l'arme, et ne va sur la détente qu'en joue.
  - *La porter* : à une main, canon vers le sol ; prête, à deux mains, basse, tant qu'il reste sur ses gardes (3,5 s) ; en courant, une main, le bras balance.
  - *Dégainer* : une vraie personne qui sort une arme (CMU 139_05) ; un étui de cuir à la hanche droite, une poche à chargeurs à gauche.
  - *Recharger* : il baisse les yeux sur ses mains ; le chargeur vide tombe, la gauche en prend un à la ceinture, le glisse dans la poignée, le pousse, puis coiffe la culasse, la tire et la lâche. Le barillet s'ouvre. Demandé pendant un coup, il recharge juste après. Par ses yeux, l'arme se tient assez haut pour tout voir.
  - *Mesuré à chaque image* de chaque geste, sur chaque corps : coude sous 145°, poignet sous 65°, coudes hors du buste, mains sous 6,5 m/s.
- **Le personnage armé, quatrième essai : la prise et la posture d'un soldat** (artefact, à valider). Le fondateur a refusé la prise du troisième (« les doigts sont n'importe comment », « il tend tout direct ses bras, c'est pas la posture d'un soldat ») et demandé de vraies images. Cette fois : les figures du manuel de tir au pistolet de l'armée américaine (FM 3-23.35) et des photos de tireurs, comparées sous les mêmes angles.
  - **La prise** se calcule (`empoigne.ts`, remplacé au sixième essai) : main droite haute, sa fourche derrière la crosse, majeur sous le pontet ; la gauche comble l'autre côté, ses doigts par-dessus ; pouces à gauche, vers l'avant. Chaque doigt se referme phalange après phalange jusqu'à toucher la crosse ou l'autre main, à la taille de chaque corps.
  - **La posture** : pied gauche devant, genoux fléchis, buste penché depuis les hanches, épaule gauche un peu avancée, coudes souples (le droit plié d'environ 40°).
  - **Dégainer** : la main gauche rejoint l'arme devant le corps, elle ne s'écarte plus.
- **Le personnage armé, cinquième essai : les bras de l'animation** (artefact, à valider). Le fondateur a refusé la posture du quatrième (« la poignée de la main est tordue », « c'est quoi cette position », « tu t'es même pas référé à de vraies animations avec squelette »). Il avait raison : les bras en visée étaient calculés, avant-bras montant de 35°, coudes pendants.
  - **La source** : les animations de pistolet au squelette complet de Quaternius (CC0) : viser, marcher en visant, à plat ventre. Épaules, coudes, buste et jambes en viennent ; le calcul n'amène plus que les derniers centimètres jusqu'à la mire.
  - **Arme basse** : la même pose, bras abaissés aux épaules, le canon dans l'axe de l'avant-bras. **Couché** : elle reste devant lui, à peine sous la mire.
  - Vu du dehors, la mire passe 4 cm sous l'œil, pour que les épaules restent basses ; par ses yeux, elle est exactement devant.
  - Défaut connu, à reprendre avec les armes longues : couché, la main gauche reste à près de 4 cm du bois.
  - Pour les armes longues, deux captures de vraies personnes attendent : CMU 79_96 et 80_03 (« shooting a gun »).
- **Le personnage armé, sixième essai : deux corps ne se traversent pas** (artefact, à valider). Retour sur le cinquième : « de mieux en mieux », mais la prise n'est toujours pas naturelle, la recharge manque de réalisme et montre des défauts, les transitions doivent être fluides et rapides. Règle fixée par le fondateur, valable partout : **deux corps ne peuvent pas se traverser**.
  - **La main** : premières phalanges remises aux vraies jointures, longueurs d'os mesurées (Buryanov et Kotiuk, 2010), pouce articulé au poignet. Chaque articulation a ses amplitudes humaines.
  - **La taille de l'arme** : longueur et épaisseur étaient bonnes, la crosse environ 1 cm trop haute pour une main ; raccourcie.
  - **La prise** (`outils/prises.ts`, `outils/saisie.ts` ; remplace `empoigne.ts`) : la vraie peau de chaque corps contre les vraies facettes de l'arme. Un calcul cherche la pose où la peau touche sans entrer, dans les amplitudes humaines ; résultat dans `src/style/prises.json`. 📏 Dans la page, une main posée n'entre jamais de plus de 3 mm, pour les dix corps et les deux armes (1 mm environ dans le calcul).
  - **La recharge** (`recharge.ts`) : le chargeur vide glisse de son puits par son poids, tombe, rebondit et reste au sol ; la main gauche descend coude bas à la ceinture, prend le neuf, le présente dans l'axe du puits, le pousse de la paume, tire la culasse et la lâche. 📏 Contrôlé image par image sur trois corps : au plus 4 mm, un instant, quand la main passe près du pontet. Le barillet garde les gestes de son animation : seule sa prise en main est recalculée.
  - **La vitesse** : bras menés par un ressort amorti, sans rebond. 📏 En pleine course, le coup part 0,22 s après l'appui ; arme à l'étui, 0,5 s ; recharge 2,1 s à vide, 1,5 s sinon. Un appui pendant qu'il dégaine compte.
  - **Le grain** qui apparaissait sur l'arme et les mains venait d'un calcul de facettes trop loin de l'œil : corrigé.
- **Essai Blender, un seul corps (homme) et le pistolet** (artefact « [avant et après](https://claude.ai/artifact/GbZAAbTbw7w5SvoB8KwxBp) », à juger). Demande : corps plus lisse, dégainé, prise et recharge travaillés avec les outils de Blender.
  - **Le corps** : anatomie reprise d'un corps réaliste libre (Blender Studio, CC0), ajustée au squelette du jeu ; peau fine et lisse, tissu adouci, cheveux ras. Toujours vêtu.
  - **Les gestes** : squelette, bras en cinématique inverse et courbes dans `outils/blender/gestes.blend`, que l'on peut ouvrir et retoucher. Le dégainé suit les temps du manuel ; la recharge garde l'animation réelle des mains, et le corps l'accompagne.
  - 📏 Dégainé : 0,55 s. Peau et arme se recouvrent d'au plus 1,3 mm au dégainé et 2,9 mm à la recharge (limite fixée : 4 mm).
  - ⚠️ Aucune capture libre d'un dégainé de face avec recharge complète n'a été trouvée : ces courbes sont dessinées, pas filmées.
  - ⚠️ Les neuf autres corps, le barillet et les armes longues n'y sont pas. Le monde n'a pas changé.
- **Essai d'un personnage tout fait : le barbu** (artefact « [le barbu](https://claude.ai/artifact/289SYYq3zS4kYtAGbn6PjC) », ✅ style **plié** validé le 2026-12-25 : « c'est parfait comme ça »). Demande : « on ramasse le meilleur d'un peu partout et on fusionne », puis « le 4, vas-y ».
  - `Male_Adult_05` de Microsoft Rocketbox (MIT) : sa peau, ses habits et ses poids d'os ; nos mouvements, notre dégainé, notre recharge ; la prise du pistolet et du barillet calculée pour ses mains ; un ceinturon par-dessus le gilet pour porter l'étui et la poche.
  - Deux matières : **photo** (ses images et leur relief) ou **plié** (une seule couleur par facette, tirée de ses photos, avec le rendu du monde). Le plié garde l'homme reconnaissable et l'accorde au décor : c'est la voie retenue pour tous.
  - Mesuré : moins de 4 mm de traversée au dégainé et à la recharge ; 1,1 ms par image contre 4,5 pour notre corps lisse, faute d'étoffe à calculer ; environ 930 Ko.
  - Limites : ses habits ne s'enlèvent pas et ne volent pas au vent ; il ne fait que l'homme ; au barillet, les gestes sont encore les anciens ; rien n'est dans le monde.
- **La suite des personnages** (demande du 2026-12-25)
  - ✅ Tous les personnages de la planche entrent peu à peu, en style plié.
  - ✅ **Vêtements et corps restent indépendants**, comme avant. Un vêtement serré bouge peu avec le corps et le vent ; un vêtement large bouge davantage.
  - 💡 *Une seule règle* : l'**aisance**, l'écart entre l'étoffe et la peau, mesurée en chaque endroit. Presque nulle (pull ajusté, chaussette), l'étoffe suit la peau et ne fait que des plis. Moyenne (gilet, pantalon droit), elle suit avec un léger retard. Grande (manteau ouvert, cape, robe), elle est libre : elle pèse, se balance, prend le vent. Un même habit peut être serré à la taille et large en bas.
  - 💡 *La matière compte aussi* : poids, raideur, prise au vent, eau bue. Un cuir large bouge moins qu'une toile large ; mouillée, une étoffe s'alourdit et colle.
  - 💡 *Le découpage* : visage, cheveux et mains du personnage tout fait ; un corps neutre dessous, toujours en sous-vêtements ; chaque habit devient une pièce à part, à mettre, ôter, échanger entre personnages, porter en couches, abîmer, et qui tient chaud selon son épaisseur.
  - ⚠️ *Le travail à faire* : ces personnages sont livrés en une seule peau, sans rien sous les habits. Il faut découper chaque habit, refermer ses bords, compléter ce qui était caché, l'ajuster aux autres corps.
  - ⚠️ *Le prix* : calculer l'étoffe coûte. Seules les parties larges sont calculées, et seulement près de l'œil ; à mesurer sur un vrai téléphone.
  - *Premier essai proposé* : le barbu, gilet ouvert et ample, pull ajusté, pantalon, chaque pièce s'ôtant ; un curseur de vent et un d'aisance.
- **Premier essai, encore valable pour les longues seulement** (refusé, à refaire ; `personnage.html#longues`) : les sept armes de l'atelier dans ses mains.
  - *Les gestes* : porter, marcher, courir, tirer, recharger et prendre son arme viennent des animations de Quaternius (CC0) ; les jambes gardent les pas déjà validés.
  - *En joue* : la crosse à l'épaule, la joue sur le bois, l'œil derrière la mire, le canon là où il regarde, vers le haut comme vers le bas. Debout, baissé, à plat ventre, en marchant.
  - *Le coup* : l'arme rentre dans l'épaule et se relève, puis il la ramène. À plat ventre elle bouge moins et tire plus serré ; en marchant, plus large. La culasse à verrou se manœuvre à la main entre deux coups.
  - *Recharger* : le chargeur sort, un autre entre, la culasse s'arme ; le barillet et le double canon s'ouvrent. Vide, il recharge tout seul.
  - *La porter* : courir baisse l'arme ; en rampant, il la tient couchée dans la main droite ; rangée, une longue pend dans son dos, une courte à sa hanche.
  - *Par ses yeux* : viser met l'œil dans la mire ; le fusil à lunette ouvre un rond qui grossit, et le regard tourne alors moins vite.
  - *Commandes* : souris : clic droit viser ; F tirer ; R recharger ; 1 à 8 changer d'arme. Au doigt : un bouton pour viser (un toucher, puis un autre pour quitter), un pour tirer, un pour recharger, son arc montre ce qui reste.
- ⚠️ Aucune capture libre d'un tireur baissé ou couché n'a été trouvée : le bas du corps vient de vraies personnes filmées, les bras de la capture debout, et un calcul pose les mains sur l'arme et la crosse à l'épaule.
- ⚠️ À la souris, rien ne montre encore les coups qui restent. Un enfant n'a pas été réglé pour ces armes.
- ⚠️ Pas encore dans le monde : l'arme s'y tient toujours avec la pose de l'archer.

### Partie 3 : les armes, faites de pièces
- ✅ Dessin très proche des vraies armes, épuré, où le bois et le métal se distinguent au premier regard.
- ✅ Une arme est un **assemblage de pièces** : elle se démonte, se remonte, s'entretient. Mal assemblée, elle ne marche pas.
- ✅ Une section de l'atelier des armes pour démonter, essayer, et **voir au travers** le mécanisme en marche.
- ✅ Les pièces s'usent à l'usage, selon les lois.
- 💡 Modèles originaux, sans marque ni copie d'un modèle réel. Les pièces montrent un principe de jeu : ni cote, ni plan, ni façon de fabriquer une vraie arme. La « pierre d'orage » reste inventée.
- **Le dessin, premier essai** (artefact, à valider) : `armes.html`, sept armes de 9 à 16 pièces — pistolet, barillet, mitraillette, fusil d'assaut, fusil, fusil à lunette, double canon (il remplacerait le tromblon). On les tourne, un curseur les ouvre, on touche une pièce pour savoir à quoi elle sert. Métal, bois et usure au choix.
- 💡 Le métal renvoie le ciel et la lampe, facette par facette ; le bois reste mat et se plie en triangles. Oublié, le fer rouille, le cuivre verdit, l'éclat s'en va.
- ✅ Dessin validé le 2026-12-25.
- **L'atelier** (même artefact, ✅ validé le 2026-12-25, à améliorer plus tard ; règles dans `src/marcheur/assemblage.ts`) :
  - on ôte et l'on remet chaque pièce à la main, dans un ordre possible ; ce qui gêne se dit et se montre. Oublier une pièce est permis ;
  - sans ressort : un coup, puis la culasse reste en arrière ; sans détente : rien ; sans visée : elle tire à côté ; sans crosse : elle recule fort ;
  - chaque coup salit et use : la suie finit par enrayer, le ressort cède le premier (1 500 coups), un canon de métal faible s'use bien plus vite. Une pièce sortie se nettoie ou se remplace ;
  - on voit au travers, au ralenti : la culasse court, le ressort se serre, les cartouches montent, l'étui saute, le barillet tourne, le double canon bascule. Une cible montre la dispersion.
- 💡 Nombres du barillet, du fusil d'assaut et du fusil à lunette : proposés (`TIRS`). Une pièce remplacée est gratuite ici ; dans le monde, elle coûtera du métal ou du bois.
- ⚠️ Pas encore dans le monde : ses quatre armes gardent leur ancien dessin, et ni l'usure des pièces ni la suie n'y existent.
- ✅ Retour sur le quatrième essai : la position à plat ventre ne va pas, « on sent qu'il glisse au hasard, même pas à l'aide des mains et des pieds ».
- **À plat ventre, refait** (cinquième essai, à valider) : ramper, reculer, se tenir accoudé, se coucher et se relever viennent de vraies personnes filmées à l'université d'Ohio (ACCAD, CC BY 3.0). L'avant-bras se plante et tire, le genou d'en face pousse, le corps avance par poussées. Chaque appui garde sa place au sol (`planter`, `outils/captures.mjs`). Couché, on n'avance que dans l'axe de son corps : pour aller de côté, il se tourne ; pour regarder derrière, il pivote sur ses coudes. Allures : 0,55 m/s devant, 0,42 à reculons, proches de celles des personnes filmées.
- ✅ Retour sur le cinquième essai : « pas mal », mais un souci aux épaules et aux genoux quand il bouge, un mouvement un peu trop brusque, et il ne peut pas aller de côté sans changer de direction.
- **À plat ventre, corrigé** (sixième essai, à valider ; l'emporte sur les lignes du cinquième qui disent le contraire) : il garde sa direction et rampe devant, derrière, de côté et de biais. L'omoplate suit le bras au-delà de 30°, coudes et genoux plient dans leur sens et ne changent plus de côté d'un coup. Le buste roule moins. Allures : 0,46 m/s devant, 0,38 au plus à reculons, environ 0,35 de côté. Aucune capture libre de reptation de côté n'a été trouvée : elle est tirée de la personne filmée en avant (même rythme, mêmes appuis, portés sur le flanc).

## 7 sexies. Jouer à plusieurs (idée du fondateur, 2026-12-25)

**Ordre remplacé** ✅ : la partie en VS passe d'abord (§7 septies) ; ce qui suit vaut pour le monde ouvert.

✅ **Demande** : ajouter des amis, être ensemble dans le monde, tout essayer ensemble, se combattre en FPS. Rien n'est construit.

### Ce qui s'y prête déjà
- Le relief, les filons et les arbres naissent de calculs fixes : chacun les refait chez lui, à l'identique. On n'envoie que ce qui a changé : trous, bâtiments, objets, êtres, lois.
- Le combat a ses bases : balles qui volent, blessures par organe, armes, explosions.

### Ce qui manque ⚠️
- **La sauvegarde** : trous, ateliers et bâtiments s'effacent quand on recharge. Un monde qui ne se garde pas ne se partage pas : c'est le premier pas.
- **Le monde n'est écrit que pour un seul regard** : le détail (bêtes, creusement, météo) se calcule autour d'un seul joueur. Il faudra plusieurs centres.
- **Un arbitre** : une seule machine décide de ce qui est vrai (qui est touché, qui a pris la pierre). Les autres affichent sans attendre, puis se corrigent.

### Règles proposées 💡
- **Le temps** est commun : l'accélérer demande l'accord de tous. **Les lois** aussi : celui qui a ouvert le monde décide qui peut les changer.
- **Entrer** par un lien d'invitation. Pas d'inconnus au début, donc pas de modération à tenir.
- **Combattre** : permis ou non, au choix du monde. Un coup se juge à l'endroit où le tireur voyait sa cible, dans une limite courte, sinon le retard du réseau rend le tir injuste.

### Deux façons de relier les joueurs 💡
| | L'un des amis sert d'arbitre | Un serveur sert d'arbitre |
|---|---|---|
| Pour | essayer, 2 à 4 amis | combats justes, davantage de joueurs, monde toujours ouvert |
| Prix | presque rien | un abonnement, à chiffrer |
| Limites | le monde s'arrête quand il part ; il pourrait tricher ; certaines connexions ne passent pas sans relais ; les adresses réseau sont visibles entre amis | plus long à construire, à surveiller |

Commencer par le premier, avec un arbitre écrit à part, pour passer au second sans tout refaire. **Jamais la base Supabase de Hailand** : s'il faut une base, elle sera propre à AXIOME.

### Les étapes 💡
1. **Garder son monde** : tout ce que l'on change est noté, puis relu. Utile même seul.
2. **Se voir** : un lien, deux personnages au même endroit, leurs mouvements.
3. **Agir ensemble** : creuser, bâtir, se donner des objets, monter un mur à deux, partager bêtes, temps et lois.
4. **Se combattre** : tirs, blessures et mort jugés par l'arbitre ; un terrain d'essai, puis des équipes et des manches.
5. **Le serveur**, si les essais plaisent.

**Quand** 💡 : étapes 1 et 2 juste après l'entrée des personnages et des armes dans le monde, avant l'étape 7 (électricité, machines). Plus on attend, plus il y a de choses à rendre partageables.

## 7 septies. Le chemin du FPS entre amis (priorité du fondateur, 2026-12-25)

✅ **But** : pouvoir vite essayer le jeu en FPS avec ses amis. Ce chemin passe **avant** la suite des vêtements, l'étape 7 et l'ordre du §7 sexies.
✅ **Demandé, dans cet ordre** : les grandes armes en main ; un vrai son des armes ; des corps abîmables (peau, chair, sang, os, organes) avec du gore ; un décor abîmable selon sa matière et la force du coup ; une partie en VS avec des lieux de ravitaillement. Tout suit les lois.

**Le raccourci** 💡 : une partie se joue sur un **terrain fermé**, à part du grand monde. Il n'y a donc besoin ni de sauvegarde, ni de bêtes, ni de temps partagé, ni de lois à se disputer. Le monde ouvert à plusieurs viendra après, avec le même arbitre.

**Une seule loi pour tout ce qu'une balle touche** 💡 : elle part avec une énergie (½ m v²). Chaque matière en prend une part par centimètre. S'il en reste, elle ressort de l'autre côté, plus lente et déviée ; sinon elle s'arrête. Peau, os, planche, brique, tronc : seuls les nombres changent. Aujourd'hui, une balle s'arrête au premier corps ou mur touché (`tirs.ts`).

**Étape 1. Les grandes armes en main** (artefact)
- 1a. Mitraillette et fusil d'assaut ; 1b. fusil et fusil à lunette ; 1c. double canon.
- Pour chacune : prise calculée sur la vraie peau, porter, épauler, viser, tirer, recul, recharger, courir, baissé, à plat ventre, changer d'arme ; de dehors et par ses yeux. Moins de 4 mm de traversée, comme le pistolet.
- Fait sur le barbu plié. Repris : la main gauche à 4 cm du bois quand il est couché.

**Étape 2. Le son des armes** (artefact)
- 2a. Un coup en couches : claquement, souffle, corps grave, mécanisme, étui qui tombe. Propre à chaque arme. De vrais enregistrements libres s'il en existe d'assez bons, sinon mieux calculés.
- 2b. Le lieu : distance, retard (340 m/s), écho d'un mur ou d'une colline, son étouffé derrière un obstacle, claquement d'une balle qui passe près de l'oreille, direction gauche ou droite.
- 2c. Impacts selon la matière, pas, recharge : on entend où est l'autre.

**Étape 3. Les corps abîmables** (artefact)
- 3a. **La loi** : la balle traverse peau, chair, os, organes ; chaque couche garde son état. Un os plie, se fêle, casse.
- 3b. **Les conséquences** : voir le tableau.
- 3c. **Ce que l'on voit** : trou d'entrée, sortie plus large, vêtement percé, sang selon la plaie, os à nu, membre arraché avec son moignon, corps qui tombe avec son élan.
- 3d. **Se soigner** : bandage (le sang s'arrête), attelle (on marche mieux, sans courir). Un membre arraché ne revient pas avant la manche suivante.

| Touché | Ce qui se passe 💡 |
|---|---|
| Cerveau | mort immédiate |
| Cœur | il s'effondre en quelques secondes |
| Poumon | souffle court, il ne court plus, puis il faiblit |
| Ventre | il tient debout, plié, et se vide peu à peu ; soigné à temps, il vit |
| Genou, tibia, cuisse | l'os casse : il boite ou tombe, et peut ramper ; une grosse artère ouverte tue vite |
| Bras, main | il lâche l'arme ou vise mal ; il lui reste l'autre main et une arme courte |
| Plusieurs coups au même endroit | la chair et l'os qui restent ne portent plus : le membre s'arrache |
| Fusil à lunette | assez d'énergie pour arracher en un coup, ou traverser quelqu'un |

- ⚠️ Honnêteté : en vrai, un pistolet arrache rarement une jambe. Les nombres seront choisis pour que quelques balles au même endroit suffisent, et dits comme tels ; ils se changent dans l'œil des lois. Les temps de saignement seront raccourcis pour une partie, et dits aussi.
- Adultes seulement : aucun enfant dans une partie, aucune plaie d'enfant montrée.

**Étape 4. Le décor abîmable** (artefact)
- 4a. Terre, sable, bois, brique, pierre, métal : profondeur, traversée, ricochet sur ce qui est dur et rasant, éclats et poussière.
- 4b. Les trous restent et s'ajoutent : un mur mince cède sous des tirs répétés, un tronc entamé tombe, une planche se fend. L'effondrement existant décide de la chute.
- 4c. S'abriter a donc un sens : une planche cache, un mur de brique arrête le pistolet, un gros mur ou un talus arrête aussi le fusil à lunette.

**Étape 5. Se voir à deux, en ligne** (petit essai)
- Un lien envoyé à un ami, deux personnages sur le terrain, mouvements et tirs vus des deux côtés. Mesurer le retard sur deux vrais appareils. À faire avant la partie : c'est le point le plus incertain.

**Étape 6. La partie en VS**
- 6a. Le terrain : fermé, symétrique, avec murs, arbres, hauteurs, bâtiment à étage.
- 6b. Le ravitaillement : munitions, soins, armes. Lieux connus, à découvert ; ils se vident et se remplissent après un délai annoncé. Il faut prendre un risque pour y aller.
- 6c. Les manches : un contre un, puis équipes ; un tir juste décidé par l'arbitre ; le décor et les corps repartent neufs à chaque manche. Première règle proposée : pas de retour avant la fin de la manche, premier à cinq.
- 6d. Seul, un adversaire simple pour s'entraîner et régler le jeu.

**Décidé pour la partie** ✅ (2026-12-25)
- But : **élimination**.
- Armes : **libre choix** au départ.
- **En équipe** : un blessé grave peut être traîné à l'abri et soigné par un coéquipier.
- Premier terrain : un **village en ruine** (murs minces et épais, étages, quelques arbres).
- **Une loi change à chaque manche** : pesanteur de la Lune, vent violent, presque plus d'air (armes quasi muettes), nuit noire… 💡 Le perdant choisit la suivante.
- **Équilibre des armes** : le poids ralentit la course, peu de balles au départ, surtout pour les armes puissantes. Le fusil à lunette : lourd, lent, cinq balles, son coup trahit sa place.
- **Ravitaillement** : des caisses fixes **et** une caisse qui tombe du ciel.
  - Fixes : le puits (soins, à découvert), la cave (munitions, une seule entrée), le clocher (balles de fusil à lunette, belle vue mais visible, murs qui peuvent céder).
  - Du ciel : annoncée, au milieu de la manche, visible de tous ; une arme rare ou une charge. La loi de la manche agit sur elle : lente sur la Lune, déportée par le vent.
  - Ouvrir prend environ trois secondes, mains occupées, avec du bruit. On fouille aussi les morts.
- **Fin de manche** : après quatre minutes, le village s'effondre depuis ses bords et pousse vers le centre.
- ⏳ **Choix laissé pour plus tard par le fondateur : que fait-on une fois mort ?**
  - Soit regarder par les yeux de ses coéquipiers.
  - Soit devenir le Marcheur, invisible des vivants, libre dans le village, qui voit les lois agir (conseillé). Avec, en option, un petit pouvoir par manche (rafale, pesanteur plus faible une seconde, poussière) qui ne tue jamais directement ; et rien dans le jeu pour dire à son équipe où est l'ennemi.
- 💡 Proposé, pas encore confirmé : revoir le tir décisif au ralenti en fin de manche, avec le trajet de la balle et ce qu'elle a traversé.
- 💡 Proposé, pas encore confirmé : la loi est annoncée avant le choix des armes ; traîner un blessé occupe une main (pistolet seulement, pas lent), le blessé peut tirer et laisse une trace de sang ; cœur et cerveau ne se sauvent pas.

**Préparé dès l'étape 3** 💡 : ce qui blesse ou casse passe par un **arbitre** séparé de l'affichage, sans hasard caché, pour que deux téléphones disent la même chose.

**Risques** ⚠️ : fluidité sur téléphone quand sang, trous et débris s'ajoutent (nombre limité, les plus anciens s'effacent) ; certaines connexions d'amis ne passent pas sans relais, qui peut être payant ; la visée au doigt contre une souris n'est pas égale, à régler après essai.

## 7 octies. La grande vision : l'histoire, les batailles, la Lune (fondateur, 2026-12-25)

**Place** : après le chemin du FPS (§7 septies). Rien n'est construit. Précise les phases 6 à 8 du §11.

### L'histoire qui naît toute seule ✅ (idées du fondateur, mises en forme avec ChatGPT)
- **On programme les lois, pas les événements.** Aucun empire, aucune époque n'est prévu d'avance ; l'histoire réelle montre ce qui est possible, elle n'est pas un scénario. Le hasard joue dans les limites des lois.
- **L'individu** : énergie, faim, soif, sommeil, fatigue, immunité, vieillesse, gènes transmis avec des variations. Hériter d'un corps n'est pas hériter d'un savoir.
- **Sa tête** : il ne sait que ce qu'il a perçu ; une mémoire limitée qui oublie et déforme ; un caractère (curiosité, prudence, ambition, sociabilité, méfiance, persévérance, empathie, impulsivité, créativité) que la vie modifie. Il perçoit, pèse ses besoins, se souvient, choisit, voit le résultat, s'adapte. Sans IA générative obligatoire.
- **Le savoir est au centre** : il s'acquiert (curiosité, besoin, observation, essai, erreur, enseignement), se transmet, **se perd** et se redécouvre. Le progrès n'est pas une ligne droite.
- **Les liens** : amitié, confiance, rivalité, famille ; ils viennent de ce que l'on a vécu ensemble.
- **L'économie** part des besoins : surplus, échange, métiers, marchés, richesse, inégalités.
- **La politique** : familles, clans, villages, villes, États ; aucune étape n'est obligatoire, tout peut s'arrêter ou s'effondrer.
- **Les maladies** : contagion, immunité, soins, croyances fausses, épidémies qui changent l'histoire.
- **Le monde vit sans le joueur**, et **chaque état a une cause que l'on peut remonter** : qui a fondé cette ville, pourquoi elle est tombée.
- Trois niveaux de détail, aux mêmes principes : voir §7.3.

### Les grandes batailles ✅ demandées, 💡 façon de faire
- **Demandé** : l'Antiquité (Rome et d'autres), la seconde guerre mondiale, le contemporain, jusqu'à l'arme nucléaire.
- **Deux portes** 💡 : dans le monde vivant, une guerre naît de ses causes. À côté, une **bataille à lancer** : on choisit l'époque, le lieu, les camps et leur savoir ; seul le départ est fixé, le résultat ne l'est jamais.
- *Une époque* = des armes, des protections, des véhicules, des façons de se battre. Les lois ne changent pas : un glaive, une balle et un obus passent par la même loi de traversée.
- *Antiquité* : boucliers, lances, rangs qui tiennent ou se brisent, chevaux, engins de siège. À construire : mêlée à beaucoup, formations.
- *Seconde guerre et contemporain* : infanterie d'abord, puis chars, artillerie, avions. À construire : véhicules, blindage, ordres d'équipe.
- *Le moral* 💡 : chacun voit tomber les siens, a peur, tient ou fuit. C'est souvent lui qui décide.
- *Le nombre* ⚠️ : combattants détaillés près de soi, groupes simplifiés au loin ; combien, à mesurer sur téléphone.
- *L'arme nucléaire* : la loi des explosions à très grande énergie (éclair, chaleur, puis souffle qui arrive après), incendies, retombées portées par le vent, terre et gens malades longtemps. Connue par sa seule énergie, jamais par une fabrication. 💡 Dans le monde vivant, elle demande tout un État et son savoir, et ses suites se subissent des années.
- Adultes seulement au combat. Modèles et insignes originaux.

### Aller sur la Lune ✅ demandé, 💡 façon de faire
- **Il faut en remplir les conditions** : métaux légers, carburant, oxygène, électricité, calcul de trajectoire, combinaison étanche. Donc après l'étape 7 et des ateliers nouveaux. Le Marcheur, lui, peut y aller quand il veut.
- **Le voyage suit les lois** : poids au décollage, étages largués, carburant compté, environ 11 km/s pour partir, environ trois jours, freinage sans air donc sans parachute.
- **Sur place** : pesanteur six fois plus faible, pas d'air, aucun bruit, environ +120 °C au soleil et −170 °C la nuit, oxygène compté. Une combinaison percée se vide.
- **S'y battre** : balles sans frein ni vent, silence, recul qui déséquilibre. 💡 La manche « Lune » du §7 septies en est le premier pas.

### L'ordre proposé 💡
1. Le FPS entre amis (§7 septies). 2. Une bataille moderne à pied, avec des combattants menés par l'ordinateur. 3. Une bataille antique. 4. L'étape 7 et la Lune. 5. Les humains, leur savoir et leurs peuples. 6. Véhicules, puis arme nucléaire ; dans le monde vivant, elles attendent les États.

⚠️ Le plus incertain : une histoire qui naît seule demande beaucoup de réglages ; commencer par un seul village de quelques dizaines de personnes, sur plusieurs générations.

## 8. La prise en main 💡

⚠️ À revoir avec §7 bis : des boutons d'action existeront quand on mène un corps ; rien à l'écran en vue libre.

Aucun bouton permanent. **Les mêmes gestes pour tous les êtres** ; c'est le corps qui leur donne leur sens.

| Geste | Effet aujourd'hui (phase 1) ✅ | Effet prévu avec les êtres vivants 💡 |
|---|---|---|
| **Toucher** | voir les forces d'un astre ; choisir un lieu sur le globe ; sur le Marcheur : sauter | agir : boire, cueillir, saluer |
| **Double toucher** | aller sur un astre, descendre au sol | **devenir** l'être touché |
| **Appui long** | **l'œil des lois** | idem, sur un être, une rivière, un arbre |
| **Un doigt qui glisse** | déplacer le sol sous soi, à toute hauteur ; lâché en mouvement, il glisse encore (dans l’espace : tourner la vue) ; **parti du Marcheur : le mener**, plus loin = plus vite, un second doigt le fait sauter | se diriger quand on incarne un être ; plus loin = plus vite |
| **Balayer d'un coup** | — | un élan : sauter, lancer, bondir, décoller |
| **Pincer** | changer d'échelle, vers l'endroit pincé | idem |
| **Glisser deux doigts de côté** | tourner autour (bouton droit à la souris) | idem |
| **Tourner deux doigts** | régler le temps, comme une montre | idem |
| **Glisser deux doigts de haut en bas** | changer de regard : du monde habillé aux seuls traits (touche A) 💡 | idem |

Le double toucher change de sens quand il y aura des êtres : sur un astre, on y va ; sur un être, on le devient ✅.

- **Modifier une loi** : dans l'œil des lois, on fait glisser un nombre **dans l'équation elle-même**. Le monde réagit aussitôt. Un geste inverse rend la valeur réelle.
- **Apprendre** : un geste est montré une seule fois, au moment où il sert.
- **État du corps** : visible sur le corps (posture, souffle, démarche) et dans des jauges : vie, eau, faim, repos, chaleur, souffle.
- **Ordinateur** : chaque geste a son équivalent à la souris et au clavier.
- Retour en arrière : limité aux derniers instants ; un monde vivant entier est trop lourd à rembobiner loin.

## 9. Le style ✅ (validé le 2026-12-22)

Validé par le fondateur sur la planche (`planche.html`) ; d'autres améliorations viendront plus tard.

- **Origami** : aucune courbe directe, que des facettes planes et des arêtes droites.
- **Deux regards sur le même monde, en fondu.** *Axiome* : des traits ; on voit à travers un corps ses propres plis, ses os et ses forces, jamais le sol derrière lui. *Habillé* : une couleur par facette, matière dessinée en traits, jamais d'image plaquée ; de jour ou le soir.
- **La lisibilité d'abord** : un pli trop serré à l'écran s'efface, la silhouette reste. C'est aussi la limite de calcul.
- **Les êtres** : une seule peau, membres cousus, plis resserrés aux articulations ; chaque partie bouge à son rythme, un pied posé ne glisse pas. Mis au point au Laboratoire avant d'entrer dans le monde. Le Marcheur reste en bâton.
- **Le relief** : dessin d'architecte (courbes de niveau, hachures des pentes, profils) ; l'eau en traits qui coulent.
- **Toujours valable** : aucune couleur, surbrillance ni trait épaissi pour signaler quelque chose ; forces en flèches fines ; narrateur en sous-titre ; l'eau, le vent et la chaleur se disent par le mouvement des traits.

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

## 11. Le plan d'attaque ✅

Chaque phase est jouable, validée par toi avant la suivante, et **rend ses propres lois visibles et modifiables**.

| # | Phase | Ce que tu peux faire | Terminé quand… |
|---|---|---|---|
| **1** ✅ | **L'univers et ses lois** (construite le 2026-12-21) | Plonger du système solaire au sol terrestre ; changer une loi ou une masse et voir l'effet en direct sur la Terre | périodes justes ; zoom continu ; aucun bouton |
| **2** | **Le sol vivant** : relief, eau, climat, premières plantes | Suivre une rivière de sa source à la mer, voir une graine devenir arbre | l'eau descend toujours ; la forêt apparaît sans être dessinée |
| **3** | **L'animal** | Devenir abeille, criquet, poisson, gazelle, lion | l'équilibre tient plusieurs générations sans aide |
| **4** 💡 | **Le Marcheur** | Mener son vrai corps, user de ses pouvoirs, le quitter endormi | on le mène au doigt et au clavier ; les êtres réagissent à lui |
| **5** 🔨 | **La survie** (étapes 1 à 3 validées, étape 4 construite, à valider ; puis l'ordre de §7 quater, étapes 1 à 5 validées, laboratoire et armurerie validés, armes à feu et explosions à valider) | Devenir humain : récolter, creuser, fabriquer, se chauffer | on passe une année en partant de rien |
| **6** 💡 | **Les humains et le savoir** | Vivre parmi eux : apprendre, enseigner, élever, vieillir | un savoir se transmet ou se perd |
| **7** 💡 | **Les peuples** | Échanger, s'allier, combattre, faire la paix | chaque guerre a une cause qu'on peut remonter |
| **8** 💡 | **Marcher sur les autres mondes** | Marcher sur les planètes solides, flotter dans les gazeuses | poids exact partout |

Ordre ✅ du fondateur (2026-12-21) : « d'abord le système solaire ainsi que les lois, leurs conséquences en direct sur la Terre, et on se concentre sur les habitants de la Terre ». Les autres mondes passent donc à la fin 💡. Les phases 3 à 5 sont les plus incertaines et demanderont beaucoup de réglages.

### Phase 1 : ce qui est construit, ce qui manque
- **Construit** : registre des lois (`src/noyau/`), gravitation entre les onze astres depuis leurs vraies positions du 1er janvier 2000, rotation et saisons, climat par bande de latitude, zoom continu, gestes, œil des lois, univers jumeau tracé en pâle, événements racontés.
- **Simplifié, et dit comme tel** : courants marins en moyenne de l'année, par cases de 185 km ; temps qu'il fait tiré d'un hasard fixé d'avance, pas prévu par calcul de l'air (vents et différence terre-mer ajoutés en phase 2) ; ni marées ni éclipses.
- ⚠️ **À vérifier** : la fluidité sur un vrai téléphone (non mesurable ici).

### Phase 2 en détail : le sol vivant 💡
1. ✅ **Le globe en carreaux** (construit et validé le 2026-12-22) : la Terre découpée en carreaux qui se divisent quand on approche ; calculés hors de l'image (Web Worker) pour rester fluides.
2. ✅ **Le vrai relief** (construit et validé le 2026-12-22) : altitudes et fonds marins ETOPO 2022 de la NOAA ✅ (domaine public CC0, un point tous les 5,5 km) ; de près, du détail ajouté par bruit **et** par érosion, depuis une graine.
3. ✅ **L'eau** (construite et validée le 2026-12-22) : elle suit la pente ; rivières là où elle s'accumule ; lacs dans les creux ; niveau de la mer modifiable.
4. ✅ **Un climat plus vrai** (construit et validé le 2026-12-22) : différence terre et mer, altitude qui refroidit, grands vents simplifiés, pluie. Les déserts et les forêts en découlent.
5. ✅ **Herbe et arbre** (construits et validés le 2026-12-22) : pousse = lumière × rendement × chaleur × eau ; l'arbre tient s'il paie son bois et boit assez. Le paysage apparaît sans être dessiné. Chaque arbre a son âge, tiré de sa place : pas de tic aléatoire, on peut donc avancer d'un siècle sans rien rejouer.
5 bis. 🔨 **Ce qui manque à l'eau et à l'air** : (a) **nuages** et (b) **crues** ✅, **vagues, vent qui change, tempêtes et cyclones** ✅ : demandés, construits et validés le 2026-12-22. (c) ✅ **érosion au fil du temps** (construite et validée le 2026-12-22) : l'eau emporte la terre des pentes et la dépose dans les plaines. (d) 🔨 **courants marins** (construits le 2026-12-22, à valider) : le vent pousse la mer, qui porte la chaleur (l'Europe plus douce, le désert côtier du Pérou). Proposition : (a) et (b) avant le Marcheur, (c) et (d) après.
6. ✅ **Le Marcheur marche** (construit et validé le 2026-12-22) : sur le relief, avec la pesanteur du lieu. Un corps nouveau (`marche.ts`), et non le contrôleur de la v1, qui supposait un sol plat et sans fin : ici tout vient de la somme des forces. Nager viendra plus tard (💡).
7. **Œil des lois** sur le sol : pente, écoulement, pluie, croissance.

### Phase 3 en détail : l'animal 💡 (ordre revu le 2026-12-22 : « d'abord les fondements et priorités »)
1. ✅ **Le corps de la gazelle** (construit) : marche, souffle, faim, soif, organes.
2. ✅ **L'herbe s'use et repousse** (validé) : ce qui est brouté manque aux autres. Sans cela, aucun équilibre possible.
3. ✅ **Sa tête** (validé) : ce qu'elle voit, entend et sent ; ses besoins ; le plus pressant l'emporte.
4. ✅ **Le troupeau et les générations** (validé) : naître, hériter, vieillir, mourir.
5. ✅ **Le lion** (validé) : chasser, et les premières blessures (une prise à la gorge, un coup de corne).
6. ✅ **Criquet, abeille, poisson** (validés le 2026-12-23).
7. 🔨 **L'équilibre** de tous sur plusieurs générations (construit, à valider) : des groupes voisins, avec de vrais échanges.

La **flèche** attend l'humain (phase 4) : c'est lui qui la fabrique. Les organes sont déjà prêts à être touchés.

### Ce qu'on prend aux autres jeux
On reprend des idées de fonctionnement, jamais une apparence, un personnage ou un contenu.

| Jeu | Ce qui y marche | Ce qu'AXIOME en fait |
|---|---|---|
| **Minecraft** | Peu d'éléments, qui se combinent ; un monde né d'une graine et créé morceau par morceau autour du joueur ; aucun but imposé ; la nuit change la façon de vivre | Peu de lois, qui se combinent ; relief créé à la demande depuis une graine (phase 2) ; aucune mission ; jour, nuit et saisons donnent le rythme. **Différence** : là-bas les règles sont fixes et on change les blocs ; ici on change les règles |
| **Universe Sandbox** | On change une masse, on voit la suite | Fait en phase 1, avec les effets poussés jusqu'au sol, et le monde réel tracé en pâle pour comparer |
| **SpaceEngine** | Un seul zoom, à l'échelle vraie | Fait en phase 1, jusqu'aux pieds du bonhomme |
| **Everything** | On peut être n'importe quoi, avec la même prise en main | Mêmes gestes pour tous les corps (phase 3) |
| **Spore** | De la cellule à la galaxie | Sa leçon : ses étapes sont presque des jeux séparés. Ici, un seul monde et une seule chaîne |
| **WorldBox** | On regarde des peuples vivre d'en haut | Vue d'en haut et vue d'un habitant dans le même zoom |
| **Dwarf Fortress** | Des histoires naissent de règles simples | Chaque événement garde ses causes, qu'on peut remonter |
| **Ancestors** | Un savoir s'apprend, se transmet, se perd | Phase 4 : le feu ou l'outil disparaît si personne ne l'enseigne |
| **Black & White** | Le geste remplace le menu | Fait en phase 1 : aucun bouton permanent |

## 11 bis. Les méthodes : comment les jeux génèrent le monde, et ce qu'on en fait

Explication donnée au fondateur le 2026-12-21. Chiffres de Minecraft d'après la version 1.18 et suivantes ⚠️ (ils varient selon les versions).

### Ce que fait Minecraft
| Mécanisme | Comment ça marche |
|---|---|
| **Graine** | un seul nombre ; une fonction (graine, position) → toujours le même bloc. Rien n'est stocké d'avance, seuls les morceaux visités ou modifiés sont enregistrés |
| **Tronçons** | colonnes de 16 × 16 blocs, préparées autour du joueur (distance d'affichage) ; une distance plus courte où le monde « vit » (distance de simulation) |
| **Étapes d'un tronçon** | structures → biomes → relief → surface → grottes → décor (arbres, minerais) → lumière → créatures ; le décor attend que les voisins soient prêts |
| **Bruit de Perlin à octaves** | un hasard lisse, superposé à plusieurs tailles (continents, collines, bosses) |
| **Cinq cartes de bruit** | continentalité, érosion, pics et vallées → forme du terrain ; température, humidité → biome |
| **Densité en 3D** | pierre si la densité est positive, air sinon : surplombs et arches possibles |
| **Biomes** | chaque biome a une « adresse » dans ces cartes ; on prend le plus proche. Le climat est **imité**, jamais simulé |
| **Grottes** | trois bruits 3D (grandes cavités, tunnels, tunnels fins) ; nappes d'eau à niveaux différents |
| **Décor** | règles de placement (« tant d'essais par tronçon, sur l'herbe, en forêt ») ; hasard tiré de la graine et de la position |
| **Villages** | pièces qui s'emboîtent (place → rues → maisons), sur une grille cachée tirée de la graine |
| **Tic aléatoire** | 20 tics par seconde ; à chacun, 3 blocs au hasard par cube de 16³ près du joueur sont réveillés : une pousse grandit, l'herbe s'étend, la glace fond, le feu se propage |
| **Eau** | une source et des niveaux de 1 à 7 qui s'étalent : une règle, pas de la physique |
| **Apparition des créatures** | à plus de 24 blocs du joueur, selon le biome ; monstres seulement dans le noir ; plafond (≈ 70 monstres) |
| **Disparition** | au-delà de 128 blocs, aussitôt ; entre 32 et 128, au hasard. Aucune population n'existe loin du joueur |
| **Intelligence** | des buts rangés par priorité (fuir > suivre la nourriture > brouter > errer), chemin cherché sur la grille (A*) ; villageois avec mémoire et emploi du temps |
| **Reproduction** | deux animaux nourris → un petit, adulte en 20 min ; ni hérédité ni évolution |

### Les jeux voisins
| Jeu | Méthode |
|---|---|
| **Terraria** | tout le monde créé au départ, en une centaine de passes successives |
| **No Man's Sky** | une graine de 64 bits, ≈ 18 milliards de milliards de planètes ; relief par bruits sur la carte graphique ; créatures assemblées de pièces |
| **Valheim** | biomes selon la distance au centre : une règle simple qui crée une progression |
| **Dwarf Fortress** | relief puis **simulation** : pluie, rivières, érosion, températures ; les biomes en découlent ; puis des siècles d'histoire consignés |
| **Spore** | la démarche d'une créature est **calculée** à partir de son corps |
| **Rain World** | créatures avec faim, peur, préférences ; l'écosystème tourne hors de la vue |
| **Elite** (1984) | huit galaxies dans quelques kilo-octets, grâce à une graine |

### Ce qu'AXIOME garde et ce qu'il refuse
**Règle :** Minecraft *imite* les effets ; AXIOME doit les *causer*. Un désert est là parce qu'il y pleut peu, et il y pleut peu à cause de la latitude et des vents ; sinon on ne voit plus les lois, on voit du bruit.

| ✅ On garde | Où |
|---|---|
| Graine et calcul à la demande | relief fin de la Terre, identique à chaque visite (phase 2) |
| Tronçons, détail qui baisse avec la distance | carreaux du globe (phase 2) ; déjà le cas pour le zoom |
| Bruit à octaves | **seulement pour le petit détail** ; les grandes formes viennent des vraies données et de l'érosion |
| Étapes ordonnées, le voisin attend | relief → eau → sol → plantes, dans l'ordre de la chaîne des lois |
| Tic aléatoire | croissance des plantes, mais soumise aux lois : sans eau ni lumière, rien ne pousse |
| Buts par priorité, chemin sur grille | base des animaux ; les priorités viennent de besoins réels (faim, soif, peur, fatigue) |
| Pièces qui s'emboîtent | abris des clans (phase 4) |
| Simulation et chronique (Dwarf Fortress) | les peuples : chaque événement garde ses causes |
| Démarche calculée (Spore) | la démarche suit le corps et la pesanteur |

| ❌ On refuse | Pourquoi | À la place |
|---|---|---|
| Biomes choisis par bruit | ce serait une conséquence réglée directement | biomes issus du climat simulé |
| Eau par niveaux | ce n'est pas une loi | l'eau suit la pente et s'accumule |
| Populations qui n'existent qu'autour du joueur | l'équilibre lions / gazelles n'aurait aucun sens | trois niveaux de simulation (§7.3), sans créer ni supprimer personne |
| Reproduction sans hérédité | pas d'évolution possible | l'enfant mélange ses parents, avec de petites variations |

## 12. Les risques

- **Fluidité sur téléphone.** Mesurée à chaque phase ; le détail baisse avant la fluidité.
- **Équilibre de la vie.** Un écosystème simulé s'effondre facilement. D'où huit espèces seulement, et des essais automatiques sur des centaines d'années.
- **Lois extrêmes.** Certaines modifications détruiront le monde. C'est voulu ; on doit pouvoir revenir au monde réel d'un geste.
- **Taille du projet.** On ne commence pas une phase tant que la précédente n'est pas solide.

## 13. Décisions du 2026-12-21 ✅

Validées par le fondateur (« je suis d'accord avec tes propositions »).

| # | Question | Décision |
|---|---|---|
| 1 | La Terre : vraie ou inventée ? | **La vraie** : on reconnaît le monde, et les lois se vérifient |
| 2 | Sur une planète mortelle, l'être meurt-il ? | **Oui pour un vivant.** Le Marcheur, lui, est un explorateur protégé qui va partout |
| 3 | Quand l'être qu'on incarne meurt ? | On redevient regard, libre d'en choisir un autre ; le monde continue |
| 4 | L'atelier et les expériences de la v1 ? | Conservés à part (`atelier.html`) |
| 5 | Double toucher | Sur un astre : y aller ; sur un être : le devenir |
| 6 | Le plan (§11, §11 bis) | Validé : phase 2, le sol vivant |
| 7 | Le relief | **Dessin d'architecte** : courbes de niveau, hachures des pentes, profils ; l'eau en traits qui coulent |
| 8 | La couleur, les créatures | **Origami**, regard Axiome et regard habillé, validé le 2026-12-22 : voir §9 |

---

## Journal

- 2026-12-21 — Nouvelle définition donnée par le fondateur ; vision et plan réécrits (v2). Essais de faisabilité : orbites des neuf planètes, coût de décision des êtres vivants, précision des nombres. Aucun code du jeu modifié.
- 2026-12-21 — Feu vert du fondateur ; ordre fixé (univers et lois, puis habitants de la Terre). **Phase 1 construite** : nouvelle page d'accueil `index.html`, l'atelier de la v1 passe sur `atelier.html`. Mesuré : périodes des neuf planètes comptées sur le mouvement réel, à 1 % (géantes 2 %, Pluton 3 %) ; Terre à 147 millions de km du Soleil au départ ; −18 °C sans effet de serre, 12 à 18 °C avec. Soleil deux fois moins massif : la Terre s'échappe, puis gèle entièrement. Ajout de ce qu'on retient des autres jeux.
- 2026-12-21 — Revue du plan avec le fondateur. Ajout du §11 bis (méthodes de génération de Minecraft et des jeux voisins, ce qu'on garde et ce qu'on refuse), de la phase 2 en détail, et des gestes tels que construits.
- 2026-12-21 — Le fondateur valide le plan et les propositions du §13. Discussion ouverte sur le style.
- 2026-12-21 — Relief en dessin d'architecte validé. Le fondateur demande de revoir le style : couleur possible ? créatures au-delà du bâton ? coût sur téléphone.
- 2026-12-22 — **Planche de style** (`planche.html`, `src/style/`) : une même savane en trois écritures (trait seul, trait et aplats, lumière du soir), avec lion, gazelles, famille humaine, criquet, abeille et le Marcheur en bâton. Les êtres sont faits d'os, et leur enveloppe est calculée (`enveloppe.ts`). Choix du fondateur attendu.
- 2026-12-22 — **Style décidé dans son principe par le fondateur : l'origami.** Aucune courbe : tout est facettes planes et arêtes droites. Deux regards sur le même monde, en fondu : **Axiome** (plis vus à travers les corps, os, poids et réponse du sol) et **habillé** (une couleur par facette, matière dessinée en traits, jamais d'image plaquée), de jour ou le soir. Limites de calcul : transparence jusqu'à 18 m, puis plis visibles seulement ; un corps perd ses plis les plus plats en s'éloignant. Le Marcheur reste en bâton. Planche refaite (`pliage.ts`, `etres.ts`, `planche.ts`) avec un lion et une gazelle qui marchent sans que leurs pieds glissent ; l'ancienne enveloppe lisse est supprimée. Validation de la planche attendue.
- 2026-12-22 — **Style : regard Axiome éclairci, articulations refaites, laboratoire.** Demandes du fondateur après la planche en origami. (1) Un pli ne se dessine que s'il a la place à l'écran : trop serré, il s'efface et il reste la silhouette ; le calcul est fait par la carte graphique, pli par pli. (2) En Axiome chaque corps a une surface : on voit à travers lui ses propres os et ses propres plis, jamais le sol ni un autre corps (pochoir numéroté). (3) Chaque être est une seule peau, membres cousus dans le tronc, plis resserrés aux articulations (`humain.ts`, `quadrupede.ts`, `insectes.ts` ; `etres.ts` supprimé, décor dans `decor.ts`). (4) Laboratoire dans la planche : humain, humaine, lion, criquet, abeille, avec leurs mouvements et un ralenti ; les pieds posés ne glissent pas, un temps de vol au galop, le criquet marche sur un trépied et saute en parabole. Calcul : 4 à 5 ms par image pour la savane dans l'environnement de travail, téléphone réel non mesuré. Validation du fondateur attendue.
- 2026-12-22 — **Le fondateur valide le style** (« ce style me convient »), améliorations possibles plus tard. §9 réécrit. Prochaine étape : phase 2, le sol vivant.
- 2026-12-22 — **Phase 2, étape 1 construite : le globe et le vrai relief** (à valider). La Terre lisse et le sol plat sont remplacés par un globe plié en facettes, de l'espace jusqu'à des plis d'un mètre et demi sous les pieds. Altitudes et fonds marins réels ; sous 5 km, détail calculé depuis une graine, fort là où le vrai terrain est accidenté. Deux regards en fondu : habillé (terre nue, roche, neige et mer, une couleur par facette) et Axiome (plis, courbes de niveau, rivage, fonds marins visibles). Deux constantes de plus dans l'œil des lois : le niveau de la mer et le refroidissement par kilomètre (6,5 °C), d'où la neige des sommets. **Simplifié, et dit comme tel** : une maille de 5,5 km adoucit les sommets (l'Everest y perd plus de 1 000 m) et les vallées étroites ; tout creux sous le niveau de la mer est rempli, même sans lien avec l'océan (mer Morte) ; l'« érosion » n'est encore qu'un frein du détail sur les pentes, la vraie viendra avec l'eau ; la neige suit la température seule, sans la pluie ; de loin le relief est agrandi (jusqu'à × 12), et c'est écrit à l'écran. ⚠️ Fluidité sur un vrai téléphone toujours non mesurée.
- 2026-12-22 — **Le fondateur valide l'étape 1 de la phase 2** (globe et relief) et lance l'eau et le climat.
- 2026-12-22 — **Phase 2, étape 2 construite : l'eau et le climat** (à valider). *Pluie* (`pluie.ts`, 216 × 108 cases, quatre saisons) : l'air monte où il fait le plus chaud et retombe à 30° (loi de Held et Hou : tour plus court, désert plus près de l'équateur), vents déviés par la rotation, terre plus chaude que la mer en été (mousson), vapeur (+ 7 % par degré, modifiable), pluie devant les montagnes. Une vingtaine de réglages, trouvés par essais contre la pluie mesurée dans environ 70 lieux ; aucun lieu n'est réglé à la main. *Rivières* (`outils/eaux.py`, `eaux.ts`) : 396 516 mailles de 5,5 km tirées du vrai relief, 57 lacs ; débit = ce qui tombe moins ce qui s'évapore, accumulé vers l'aval ; un lac monte jusqu'à perdre autant qu'il reçoit. 📏 Sans l'avoir réglé, la Caspienne se pose vers −25 m (réel : −28 m). 📏 Rhin, Danube, Congo, Mississippi : débit à 25 % près environ ; Amazone 3,5 fois trop faible, Gange et Niger bien trop faibles, Nil et Murray trop forts ; sud de l'Arabie et corne de l'Afrique trop humides. *Vu* : rubans pliés à la vraie largeur, vallée creusée dans le sol, sable ou terre sombre selon la pluie et la soif de l'air ; en Axiome, vents et averses en traits ; au sol, pluie ou neige. Le moment exact d'une averse est tiré au sort, sa fréquence vient de la loi. Absents : nuages, courants marins, crues, vraie érosion au fil du temps.
- 2026-12-22 — **Le fondateur valide l'étape 2 de la phase 2** (eau et climat), lance l'herbe et les arbres, demande ce que deviennent les absents (réponse : point 5 bis) et signale que le zoom reste fixé sur le Marcheur.
- 2026-12-22 — **Exploration libre.** Le zoom vise le lieu sous la souris ou entre les doigts, glisser fait glisser le sol, le bouton droit ou deux doigts de côté tournent autour. En dessous de 60 m, on tourne autour du Marcheur.
- 2026-12-22 — **Erreur corrigée dans le climat livré à l'étape 2** : l'année était coupée en 73 pas, la première saison en recevait 19 au lieu de 18 et sortait environ 12 °C trop chaude. Les étés sont maintenant plus chauds et les hivers plus froids sur les terres ; pluie et rivières réglées à nouveau sur les mesures. Faiblesses connues : Arabie et corne de l'Afrique trop arrosées, Amazone et Gange trop faibles, Nil, Zambèze et Murray trop forts.
- 2026-12-22 — **Phase 2, étape 3 construite : l'herbe et les arbres** (à valider). `plantes.ts` : la loi, en double dans la carte graphique pour la couleur du sol ; `verdure.ts` : arbres et touffes pliés, une place = un arbre toujours le même. Lois nouvelles : part de lumière gardée (0,6 %) et coût du bois (0,25 kg/m²/an). 📏 46 % de terres boisées (31 % aujourd'hui, avec les champs des humains), limite des arbres vers 2 300 m dans les Alpes et 3 400 m au Kenya. Le temps va jusqu'à un an par seconde près du sol, en sautant de jour en jour à la même heure pour que le jour ne clignote pas.
- 2026-12-22 — **Le fondateur valide l'étape 3 de la phase 2** (herbe et arbres), valide les nuages et les crues, demande une mer qui bouge avec le vent, et refuse que la vue tourne autour du Marcheur : elle doit en être « complètement indépendante ».
- 2026-12-22 — **Décision ✅ : la vue est libre.** Le Marcheur a sa propre place et la vue ne le suit jamais. On le retrouve à la demande (M, ou le mot « Retrouver le Marcheur », affiché seulement quand il est hors de vue) ; on peut aussi le faire venir (Maj + M, ou l'œil des lois). Cela remplace « en dessous de 60 m, on tourne autour du Marcheur ».
- 2026-12-22 — **Phase 2, étape 4 construite : le ciel et la mer bougent** (à valider). *Vagues* (`houle.ts`) : H = 0,24 V² / g en mer formée (Pierson et Moskowitz), moins si le vent a peu de place (JONSWAP), écume selon Monahan. *Vent, tempêtes, cyclones* (`souffles.ts`) : un hasard fixé par la graine et l'heure, réglé par les vents moyens calculés ; un cyclone demande une mer à plus de 26,5 °C (modifiable) et une planète qui tourne. *Nuages* : 📏 58 % du ciel couvert, 15 % au Sahara ; avec eux la Terre renvoie 30 % de la lumière. *Crues* : 📏 Gange × 1,9, Ob × 2,6 à la meilleure saison (neige qui fond, mousson). Corrigé au passage : le vent affiché près du sol était trop fort (environ trois fois au Sahara), il lui manquait le frottement.
- 2026-12-22 — **Le fondateur valide l'étape 4 de la phase 2** (vue libre, mer, vent, nuages, crues) et lance la marche sur le relief.
- 2026-12-22 — **Phase 2, étape 5 construite : le Marcheur marche** (à valider). `marche.ts` : poids, réaction N, frottement, vent, Archimède, freinage de l'eau, tronc ; leur somme est son accélération, et glisser, tomber, être emporté ou flotter en sortent sans être écrits. Lois nouvelles, modifiables : adhérence du sol (0,7, soit 35°) et de la glace (0,12). Allure : ½ √(g × jambe), soit 4,6 km/h (nombre de Froude 0,25), ralentie par la pente selon Tobler ; au-delà de 4 g ses jambes ne le portent plus. Conséquences nouvelles dans l'œil des lois : allure, pente ici, pente tenue. Touches : Z Q S D pour le mener, Espace pour sauter près de lui, **P pour arrêter le temps** (Espace le fait encore quand on est loin de lui). La vue l'accompagne après « Retrouver », sans se centrer, jusqu'au premier glissé du sol. **Simplifié, et dit comme tel** : troncs solides seulement s'ils sont dessinés ; vitesse du courant tirée du débit seul ; ni fatigue, ni blessure, ni nage.
- 2026-12-22 — **Le fondateur valide l'étape 5 de la phase 2** (le Marcheur marche) et lance l'érosion au fil du temps.
- 2026-12-22 — **Phase 2, étape 6 construite : l'érosion** (à valider). `erosion.ts` : les versants s'usent selon leur hauteur au-dessus des vallées et la racine du ruissellement ; les rivières creusent selon débit et pente ; la boue suit le vrai réseau, se pose où la pente manque, comble lacs et bords de mer ; la croûte flotte (83 % de ce qui part est repris). Rien ne se perd (testé). 📏 Aujourd'hui : 12 milliards de tonnes portées à la mer par an (mesuré dans la réalité : 15 à 20) ; Alpes 0,5 mm par an. En 5 millions d'années : l'intérieur des Alpes passe de 2 600 à 1 900 m, le delta du Gange avance de plus de 100 km. **Horloge des millénaires** : au-delà d'un an par seconde, le temps saute d'année en année à la même date (astres et saisons immobiles, climat à l'équilibre) ; le sol est calculé à part et l'horloge l'attend. **Simplifié, et dit comme tel** : régions de 37 km ; aucune montagne nouvelle, donc à très long terme tout s'aplanit ; ni glaciers ni vent ; l'univers jumeau garde le sol d'avant le changement de loi, il ne s'use pas de son côté. ⚠️ Connu, d'avant cette étape : le climat de départ est environ 2,5 °C trop chaud et se corrige en deux ou trois ans d'horloge ; le corriger d'emblée change le nombre de cyclones, à régler avec les courants marins.
- 2026-12-22 — **Étape 6 validée** par le fondateur (« Oui je valide »). Son constat : « sur les côtes, la mer reste immobile, elle ne commence à bouger qu'à une certaine distance des côtes ». Deux causes, corrigées : la loi de brisure ramenait la vague à zéro au rivage (il manquait le **ressac**, loi de Stockdon 2006, et les lames qui ralentissent en √(g h) et se rangent le long des fonds) ; et sous un vent de terre la mer était plate (il manquait la **houle du large**, cherchée dans douze directions jusqu'à 4 000 km). La plage reste nue sous 1,5 m : le sel.
- 2026-12-22 — **Phase 2, étape 7 construite : les courants marins** (à valider). `courants.ts` (216 × 108 cases) : le vent pousse la mer (loi de Stommel) et la rotation serre le retour contre l'est des continents (Gulf Stream, Kuroshio, Aiguilles) ; la dérive d'Ekman fait remonter l'eau froide devant le Pérou, la Californie et la Namibie ; l'eau froide et salée plonge, et c'est le sel qui choisit où : au nord de l'Atlantique, pas dans le Pacifique. La mer porte cette chaleur, le vent la donne aux terres, et pluie, neige, glace, plantes et cyclones la suivent. *Mesuré* : Irlande 3 °C de plus que Vancouver par les seuls courants ; Lima refroidie de 0,8 °C, avec un tiers de pluie en moins (854 → 585 mm) ; sans eau qui plonge, l'Irlande perd sa douceur. *Lois* : prise du vent sur la mer, eau qui plonge. *Vue* : 420 longs fils sur la mer, vus de haut, dans les deux regards. Le climat de départ, trop chaud de 2,5 °C, est corrigé (15,0 °C). Réglages de la pluie refaits, courants compris : même justesse qu'avant (écart 0,60 contre 0,62 environ). *Simplifié* : moyenne de l'année ; cases de 185 km, donc courants trop larges et trop lents (10 à 20 cm/s au lieu d'un à deux mètres) ; la quantité d'eau qui plonge est donnée, l'endroit est calculé ; une île arrête toute la houle qui vient de derrière. *Faiblesses connues* : l'effet est nul à Paris et un peu négatif à Berlin et à Bergen (réel : plus doux) ; Lima reçoit encore plus de dix fois trop de pluie (50 mm mesurés) ; l'Amazone n'a qu'un tiers de son débit. Le calcul du temps passe d'environ 0,6 à 1,3-1,6 s, hors de l'image. Fluidité sur un vrai téléphone non mesurée.
- 2026-12-22 — **Phase 2, étape 8 construite : l'œil des lois sur le sol** (à valider). `pourquoi.ts` (sans affichage) : `lireLieu` nomme le lieu et remonte ses causes, une loi par maillon ; la raison de la pluie est celle qui pèse le plus dans la formule même qui l'a calculée (`pesees`, dans `pluie.ts`) ; `trajet` suit la pente puis les rivières. 📏 Vérifié sur de vrais bassins : le Kansas vers le golfe du Mexique, l'Everest vers le golfe du Bengale, la Volga dans la Caspienne, le lac Supérieur par le Saint-Laurent. `chemin.ts` dessine le trait. « Prairie » ne se dit plus là où la plante trouve moins d'un cinquième de son eau : c'est « herbe rare », et le lieu est un désert. Limites : une seule raison donnée pour la pluie ; le temps d'une goutte ne compte ni le sol ni les lacs, où elle peut rester des années.
- 2026-12-22 — **Demandes du fondateur pour la phase 3** : organes principaux sur chaque animal, blessures et mort par les lois (flèche), cœur rouge vif qui bat en regard Axiome, instincts à l'égard de tout. Notées au §7.1 bis.
- 2026-12-22 — **Phase 3, étape 1 construite : le corps de la gazelle** (à valider). `marche.ts` reçoit un `Gabarit` : la gazelle et le Marcheur obéissent aux mêmes forces. `animal.ts` : cinq lois modifiables (cœur, effort, métabolisme, digestion, soif), prises aux lois d'échelle mesurées de la souris à l'éléphant (Kleiber, Stahl 1967, Taylor 1981 et 1982). 📏 Elles redonnent 80 W pour un humain au repos, 114 battements par minute pour une gazelle, 0,9 kg d'herbe sèche par jour ; à pleine course son souffle tient environ un kilomètre, puis elle garde l'allure que son oxygène permet. Limites connues : son crédit d'oxygène et son cœur au plus fort viennent de la chèvre et du chien ; elle ne vide pas encore l'herbe qu'elle broute ; elle n'a ni sens ni peur ; suivie de loin, elle ne se déplace pas ; au-delà d'une minute par seconde, sa faim ne suit plus l'horloge. Le regard descend maintenant à 2,5 m du sol visé (4 m avant).
- 2026-12-22 — **Corrections demandées par le fondateur** : « ça lague un peu près du sol » et la gazelle « beaucoup trop haut ». (a) Fluidité : la lenteur venait de la carte graphique, pas des calculs. Planètes lointaines en moins de facettes, herbe au-delà de 15 m simplifiée, pixels cachés écartés avant calcul (`profondeur.ts`), travail par image plafonné (il augmentait quand l'image ralentissait), et finesse de l'image qui baisse d'elle-même si l'appareil peine puis revient (`cadence.ts`). 📏 Même vue, même finesse, sur le serveur sans carte graphique : forêt 506 → 262 ms, prairie 265 → 157 ms par image. ⚠️ Pas mesuré sur un vrai téléphone. (b) Gazelle : 66 cm à l'épaule (81 avant), saut de 78 cm (1,66 m avant). (c) Ordre de la phase 3 revu : les fondements d'abord, la flèche avec l'humain.
- 2026-12-22 — **Phase 3, étape 2 construite : l'herbe s'use et repousse** (à valider). `paturage.ts` : chaque touffe visible est une réserve ; seules les touffes entamées sont gardées (12 000 au plus), chacune avec sa propre horloge. Repousse = pousse × 4 × reste × manque : à moitié broutée elle va le plus vite, et jamais au-delà de ce que la lumière donne. Elle suit la chaleur et la pluie du moment. La gazelle choisit sa touffe (hauteur contre distance) et la quitte quand une autre vaut mieux. 📏 Une prairie à 7° nord rasée se refait en 190 jours environ ; dix gazelles tour à tour sur un petit pré : la dernière mange moins de la moitié de la première. Limites connues : une touffe rasée ne meurt jamais, même broutée des années ; le crottin ne nourrit pas encore le sol ; au-delà de quinze mètres, on ne voit pas l'herbe broutée ; l'arbre ne profite pas de l'herbe qui manque.
- 2026-12-22 — **Étape 2 (l'herbe) validée. Phase 3, étape 3 construite : sa tête** (à valider). `sens.ts` : quatre lois modifiables. Vue : une chose se voit tant qu'elle dépasse 0,1° ; moins la nuit, sous les arbres, tête baissée ou si elle ne bouge pas. Ouïe : portée proportionnelle à la vitesse des pas. Odorat : le vent porte l'odeur dans un seul sens et la dilue. Peur : elle mesure un temps (distance / vitesse d'approche), pas une distance. Dans `animal.ts`, le besoin le plus pressant commande : peur, garde, souffle, soif, faim. Le cœur s'emballe avant la course. En Axiome, un trait relie la gazelle à ce qu'elle perçoit. Limites connues : la portée des pas et des odeurs, l'angle de l'œil et l'avance voulue sont des ordres de grandeur, pas des mesures ; elle ne contourne pas les obstacles, elle ne se perd pas dans un creux sans eau mais elle peut y rester ; le relief ne cache pas encore ce qui est derrière ; elle ne s'habitue pas à un homme calme ; hors de vue elle reste sur place, sa soif continue.
- 2026-12-22 — **Étape 3 (sa tête) validée. Phase 3, étape 4 construite : le troupeau et les générations** (à valider). `lignee.ts` : hérédité (moyenne des parents ± écart, sur la masse, les pattes, l'œil, la peur), croissance, vieillesse (Gompertz), durées ∝ masse^¼. `troupeau.ts` : deux premiers niveaux du §7.3 ; près du regard des corps entiers (22 au plus), loin ou quand le temps file des journées sur un pré commun de dix hectares ; le compte des vivantes est exact (testé). Nouvelles lois : contagion de la peur, groupe, naissance, hérédité, vieillesse. 📏 Six troupeaux sur six ont tenu 300 ans et une soixantaine de générations, sans aide, 10 à 55 bêtes aux relevés, un tous les vingt ans (la loi de l'herbe en annonçait 51). Ce qu'il a fallu pour tenir, et qui manquait : l'herbe hors d'atteinte des dents passe de 8 à 15 % (⚠️ choisi parce que le troupeau y tient : à 8 %, 4 troupeaux sur 6 ; à 15 %, 6 sur 6 ; à 20 %, 5 sur 6 ; à comparer à une mesure) ; la réserve de graisse de 25 à 60 MJ (environ 1,5 kg de graisse ; ⚠️ même remarque) ; une grosse bouche arrache mal l'herbe rase (Illius et Gordon, 1987) ; les adultes passent devant les jeunes ; affamée, une femelle perd son petit. Sans prédateur, elles deviennent 2 à 2,7 fois plus lourdes en 300 ans : au lion de répondre. Limites de l'étape 3 levées : le relief cache, les troncs se contournent, l'habitude existe, on ne meurt plus d'être loin du regard. Limites connues : un seul troupeau, sur un seul pré, sans migration ni échange avec d'autres ; au-delà de quelques années par seconde, il vit moins vite que la Terre ; les jeunes portent déjà des cornes ; portée des sens toujours en ordre de grandeur.
- 2026-12-22 — **Étape 4 (le troupeau) validée. Phase 3, étape 5 construite : le lion** (à valider). `lion.ts` : la lionne et le lion sont des `Espece` (des chiffres) avec le corps, les sens et la marche déjà écrits ; seule leur tête est nouvelle (affût, vent de face, charge, prise, repas, sommeil). Le clan partage ses proies, les jeunes mâles partent et peuvent revenir (toujours les mêmes individus, compte exact et testé). `blessures.ts` : une pointe s'enfonce jusqu'à épuiser son élan (½ m v² = force × profondeur), la plaie saigne et caille, le sang perdu manque aux muscles. Elle servira telle quelle à la flèche. Nouvelles lois modifiables : chasse, chair mangée, blessure, sang, étouffement ; nouvelle conséquence : lions que les gazelles d'ici nourrissent. La prise est une force, la même sur les deux corps, avec sa flèche. 📏 Chasses jouées corps contre corps, sans rien fixer du résultat : une lionne seule 9 sur 66 (14 %), deux 17 sur 66 (26 %) ; Schaller (1972) en a vu environ 17 et 30 %. Ces deux nombres servent ensuite à la vie par journées. La gorge serrée tue en deux minutes environ. Il a fallu corriger des causes, pas le résultat : une gazelle met un tiers de seconde à réagir, part moins fort qu'un lion (4,5 contre 9,5 m/s², mesures d'Elliott, 1977), lève la tête par moments. ⚠️ Deux nombres ont été choisis parmi plusieurs en regardant la réussite des chasses : à quel point l'herbe cache un lion tapi, et la distance où il charge (13 m). Ce sont des réglages, pas des mesures ; l'accord avec Schaller n'est donc pas une preuve indépendante. *Limites connues* : (a) **le clan finit toujours par s'éteindre** : sur huit histoires de cent ans, il a vécu de 25 à 90 ans, puis plus personne ; il est seul au monde, sans clan voisin d'où viendraient mâles et lionnes, comme une vraie population isolée ; c'est à l'étape 6 de le régler par une cause ; (b) un troupeau sur huit s'est éteint pendant ces cent ans ; (c) le pré du troupeau (dix hectares) est un échantillon du territoire du clan (cinquante km²) ; (d) les lions n'arrivent que si on les appelle ; (e) ils n'attaquent pas le Marcheur, ils s'en méfient à peine (phase 4) ; (f) les lionnes ne se partagent pas les rôles : à deux, c'est la gêne de l'une qui sert l'autre ; (g) aucun lion n'est encore mort d'un coup de corne dans ces histoires, car loin du regard les chasses se comptent sans blessure ; (h) les effets des lions sur les gènes des gazelles ne se distinguent pas encore du hasard.
- 2026-12-23 — **Étape 5 (le lion) validée. Phase 3, étape 6 construite : le criquet, l'abeille, le poisson** (à valider). `petits.ts` : trois `EspecePetite` (des chiffres) qui marchent, volent ou nagent avec la même `Marche` que les autres ; ailes et nageoires sont des forces, fléchées comme les autres. Un corps froid brûle dix fois moins qu'un corps chaud, et deux fois plus tous les dix degrés. `peuples.ts` : quelques individus près du regard, le reste compté (œufs, larves, adultes ; ouvrières, couvain, miel ; jeunes, adultes, algues). Nouvelles lois modifiables : sang froid, vol, nage, oxygène de l'eau, algues, ponte, nuée, nectar, danse, pollen ; nouvelles conséquences : criquets, colonies, oxygène et poissons d'ici. Sans abeilles, il naît moins d'arbres et le bosquet s'éclaircit. Au sol, le vent faiblit près de la terre (loi logarithmique) : sans cela, l'abeille était emportée. La vue descend jusqu'à quelques centimètres, et sous l'eau. 📏 Trente ans sans aide : gazelles, criquets, abeilles et poissons tiennent (testé). Limites connues : les ennemis des criquets et des jeunes poissons (oiseaux, gros poissons) ne sont pas des êtres, seulement une mortalité qui monte avec leur nombre ; les peuples sont comptés, pas suivis un par un ; le lion n'est pas dans l'essai de trente ans ; plusieurs chiffres (nectar, ponte, algues) sont des ordres de grandeur ; un banc va à l'eau assez profonde la plus proche, parfois à plusieurs dizaines de kilomètres.
- 2026-12-23 — **Étape 6 (criquet, abeille, poisson) validée. Phase 3, étape 7 construite : l'équilibre** (à valider). 📏 Point de départ, groupes isolés, 300 ans, quatre graines : les lions s'éteignent dans trois mondes, les gazelles dans le quatrième. `voisins.ts` : quatre troupeaux et quinze clans voisins, faits des mêmes individus et des mêmes lois ; nouvelle loi modifiable `voyage` (part des jeunes mâles qui partent ; à zéro, chaque groupe reste seul). Ce qui manquait ou était faux, trouvé en cherchant pourquoi un monde mourait : (a) les errants d'un clan éteint restaient figés ; (b) un trait sans prix montait sans fin : l'œil et les pattes coûtent maintenant à entretenir, la peur prend du temps sur l'herbe, et le mâle le plus lourd gagne souvent, pas toujours ; (c) l'avantage des traits face au lion était supposé, il est maintenant compté sur près de mille chasses corps contre corps (`facile`) : voir mieux aide bien moins que prévu, la masse n'aide pas, la peur a deux seuils ; (d) le gibier du territoire se compte sur quatre ans, sinon cinq prés échantillons affamaient tous les clans la même année ; (e) une jeune lionne sur trois quitte les siens même sans faim (Pusey et Packer, 1987, ⚠️ cité de mémoire), et un mâle ne garde pas une terre sans lionne. (f) huit clans, une soixantaine de lions, c'était trop peu : le hasard les éteignait encore dans 3 mondes sur 24 ; à seize clans, 📏 vingt mondes sur vingt (dix-huit graines neuves) gardent les cinq espèces 300 ans, sans aide, jamais moins de 64 lions aux relevés, un tous les vingt ans. Les pattes s'allongent des deux côtés : la course entre deux espèces apparaît seule. Limites connues : ⚠️ le nombre de clans (seize) et de prés (cinq), les quatre ans de compte du gibier et le prix de l'œil (4 %), des pattes (15 %) et du guet sont des choix, pas des mesures ; les clans voisins chassent sur des terres supposées semblables aux nôtres, et on ne peut pas aller les voir ; le voyage d'un pré à l'autre se fait d'un coup, on ne voit pas la bête marcher ; criquets, abeilles et poissons n'ont pas encore de voisins ; une seule sorte de proie pour le lion.
- 2026-12-23 — **Nouvelle direction du fondateur : le Marcheur est le joueur** (§7 bis). Tout-puissant, d'apparence mi-humaine, endormi quand on le quitte ; mode survie en prenant forme humaine ; prise en main avec boutons ; outils, minerais, chimie ; savoir et peuples. Rien n'est encore codé ; nouvel ordre des phases 4 à 8 proposé.
- 2026-12-23 — Planche du Marcheur (`marcheur.html`) : cinq apparences à côté d'un humain ordinaire, debout, en marche, usant d'un pouvoir, endormi ; de jour, de nuit, en Axiome. Choix du fondateur attendu.
- 2026-12-23 — **Les cinq apparences sont gardées, le Ciel inversé par défaut** (fondateur). La planche devient un terrain d'essai de la prise en main : marcher, courir, sauter, nager, voler, postures, ramasser, lancer, frapper, se protéger, 1re et 3e personne, corps endormi veillé par des témoins, forme humaine. Le tout se valide ensemble avant d'entrer dans le monde.
- 2026-12-23 — **Terrain d'essai refusé, puis refait** (à valider). Le fondateur refuse les mouvements, l'assise, l'apparence des humains et les boutons en texte. Refaits : 41 mouvements enregistrés (Quaternius, CC0), corps de MakeHuman (CC0) pliés en facettes, boutons ronds dessinés depuis les poses, roues des poses et des pouvoirs. Un témoin rend un salut ; il vient au côté du corps endormi et s'agenouille. Le monde (`index.html`) n'est pas touché.
- 2026-12-23 — **Retour du fondateur, puis étape 1 : les mouvements** (à valider). Trop brusques, comme dans un jeu : marche accélérée d'environ une fois et demie, départs et virages en un dixième de seconde. Remplacés par des captures de vraies personnes, avec élan, virage et saut préparé ; vitesses ramenées à 1,3 m/s et 4 m/s. Correction : les premiers mouvements étaient annoncés « enregistrés sur de vraies personnes » sans que ce soit vérifié. Boutons passés en sombre et transparent. Restent les visages (étape 2) et les boutons selon ce que tient la main (étape 3).
- 2026-12-23 — **Étape 1, deuxième retour du fondateur : course trop molle, corps pas droit, épaules déformées** (à valider). Les épaules venaient d'une erreur de transposition, pas des captures : l'alignement des clavicules les tournait de 30 à 40° vers l'avant, et la peau était pliée deux fois. Corrigé : peau gardée dans sa pose naturelle, os d'appoint aux épaules et aux avant-bras. Toutes les captures sont recalées sur **une même posture droite** ; les cycles de marche et de course sont rendus symétriques. Course tirée d'un vrai sprint, saut en course d'un vrai franchissement. Vitesses : marche 1,4 m/s, course 6,2 m/s, atteinte en moins d'une seconde. Règle du fondateur : ne jamais suivre une donnée à l'aveuglette ; prendre le meilleur de chaque source, tester, vérifier, adapter.
- 2026-12-23 — **Étape 1 acceptée ; étape 2 : l'apparence des humains** (à valider, sur `marcheur.html`). Visages et corps redessinés facette par facette, neuf personnes à choisir par leur portrait, regard vivant. Vêtements refaits en étoffes simulées, séparées du corps (demande du fondateur). Noté pour plus tard : sauter selon le pied d'appui.
- 2026-12-23 — **Étape 2 validée ; repos calmé ; étape 3 construite : les boutons selon ce que tient la main** (à valider, sur `marcheur.html`). `objets.ts`, `choses.ts`, `armes.ts` ; nouveaux gestes : poignarder et piquer (Quaternius, CC0), tirer à l'arc (capture CMU 79_86). Corrigés en passant : une première image trop tôt faisait bondir les pierres du terrain ; un bras pouvait pousser l'étoffe dans la jambe ; un témoin restait bloqué devant un obstacle.
- 2026-12-23 — **Étape 3 validée ; étape 4 construite : le Marcheur dans le monde, et le regard libre quand on quitte son corps** (à valider). Tout ce qui ne dépend pas du terrain est sorti du terrain d'essai (`mene.ts`, `commandes.ts`) ; le monde lui donne son sol, son eau, ses arbres, son vent (`incarnation.ts`) et sa lumière (`presse.ts`). Le bonhomme bâton du monde disparaît. On ne mène plus le Marcheur du dehors en le tirant à la main : on entre en lui.
- 2026-12-23 — **Étape 4 validée. Deux décisions du fondateur : en survie, on ne redevient le Marcheur qu'en dormant ou en mourant ; et du gore, « axiome c'est la réalité ». Phase 5, étape 1 construite : prendre forme humaine** (à valider). `humain.ts` : chaleur, eau, énergie, sommeil, souffle, sang, chutes, avec les lois des bêtes et sans point de vie. `chair.ts` : pâleur, sang, os, buée, dépouilles. Temps fixé tant qu'on est humain ; œil des lois fermé.
- 2026-12-23 — **Retour du fondateur sur la survie : barre de vie et jauges, effets d'écran, boutons « s'accroupir » et « ramper », arbres que l'on traverse, arbres qui disparaissent devant l'œil ; et l'étape 2, le sac** (à valider). La règle « aucune barre » est abandonnée. Les arbres disparaissaient parce que le shader rapetissait tout arbre entre l'œil et le corps, et la collision suivait : supprimé, c'est l'œil qui s'arrête. Nouvelles captures CMU 77_19, 79_68, 79_15 ; Quaternius pour ramper, cueillir et encaisser.
- 2026-12-23 — **Survie, étape 3 construite : fabriquer et faire du feu, un feu qui se propage** (à valider). `fabrique.ts`, `feu.ts` (lois pures), `feux.ts`, `flammes.ts`, `lueur.ts`, `bucheron.ts` ; loi « combustion » et constante « oxygène ». Mouvements : CMU 79_09 et 80_02, Quaternius pour se mettre à genoux, nourrir le feu et abattre. Erreurs corrigées en route : les flammes, placées en millions de mètres, étaient écrasées par la précision de la carte graphique (tout est mesuré depuis le corps) ; le bouton du sac ne paraissait que si autre chose changeait à l'écran.
- 2026-12-23 — **Survie, étape 3 validée. Demande du fondateur : aller n'importe où sur Terre, pour ne pas être limité dans ses essais ; construit. Étape 4 construite : chasser et se blesser** (à valider). `gibier.ts`, `cuisson.ts`, `homme.ts` (lois pures, testées), `broches.ts` ; scénarios `ailleurs` et `chasse`. Défaut trouvé par le scénario : la corde de l'arc se détendait avant le départ du trait. La chance de prise d'une gazelle par un lion n'est pas touchée. Trouvé aussi en rejouant trois cents ans : un jeune lion pouvait quitter son clan deux fois le même jour, ce qui en effaçait un autre ; corrigé.
- 2026-12-23 — **Notés à la demande du fondateur, rien n'est codé** : les ateliers à bâtir, la construction libre et les bâtiments avec leur statique, l'armement, l'inventaire (§7 ter) ; le sous-sol en volume, les couches jusqu'au noyau, les matières premières et leur transformation (§7 quater). Nouvel ordre proposé : le sous-sol passe avant les bâtiments, parce que leurs fondations en dépendent.
- 2026-12-23 — **Ordre des ateliers et du sous-sol validé par le fondateur. Étape 1 construite : l'établi, le coffre et le nouvel inventaire** (à valider). `atelier.ts` et `fiches.ts` (lois pures, testées), `ateliers.ts` (dessin pièce par pièce, posé sur le vrai sol), `inventaire.ts` et `vignette.ts` (sans seconde carte graphique) ; matières nouvelles : planche et pierre polie ; geste `monter` ; scénario `etabli`. Trouvé par le scénario : un caillou à terre prenait le bouton à la place de l'établi.
- 2026-12-23 — **L'établi et l'inventaire validés. Étape 2 construite : les formes libres et l'effondrement** (à valider). `forme.ts` et `tenue.ts` (lois pures, testées), `bati.ts` (dessin), `table.ts` (table de dessin), `structures.ts` (dans le monde) ; mouvements « s'asseoir sur un siège » (Quaternius, CC0) ; scénarios `formes` et `tabouret`. Trouvé en regardant les images : le tablier traversait ses poutres en tombant ; un enfant flottait au-dessus du siège ; le sac flottait derrière un dos penché. Trouvé par un scénario instable : sur une machine lente, un glissé du globe ouvrait parfois l'œil des lois. Corrigés.
- 2026-12-23 — **Formes libres et effondrement validés. Étape 3 construite : le sous-sol en volume** (à valider). `sousSol.ts` et `fouille.ts` (lois pures, testées), `chantiers.ts` et `trou.ts` (dessin) ; lois « tenue » et « intérieur », constante `colle` ; pioche, trois matières nouvelles (terre, sable, argile) ; geste de creuser tiré d'une vraie personne qui fend du bois (CMU 80_71) ; scénarios `creuser`, `galerie`, `mineur`. Trouvé en regardant les images : le bord des trous était en escalier ; l'œil passait à travers la paroi ; la loi de la pente clouait le corps sur une marche de vingt centimètres ; une pierre à terre prenait la place de la brassée de terre.
- 2026-12-24 — **Sous-sol validé. Étape 4 construite : l'argile, les minerais, le four et la forge** (à valider). `filons.ts`, `four.ts`, `metal.ts` (lois pures, testées), `fourneau.ts` ; dix-huit matières ; lois « filon » et « metal » ; gestes pétrir (CMU 79_14) et battre (Quaternius, CC0) ; scénarios `four`, `cuivre`, `forge`, `filon`. Trouvé en regardant les images : le soufflet de la forge était hors de portée des mains. Trouvé par un scénario : on ne pouvait pas allumer le four en frottant deux bois.
- 2026-12-24 — **Four et forge validés. Étape 5 construite : les bâtiments** (à valider). `maison.ts`, `assise.ts`, `charge.ts` (lois pures, testées), `mur.ts`, `architecte.ts`, `edifices.ts` ; loi « portance » ; scénarios `architecte`, `batir`, `chantier`. Trouvé en regardant les images : un mur qui bascule s'ouvrait en lamelles, chaque pan tournant à l'envers ; le jour passait entre les pierres ; le plan ne se recentrait pas quand l'écran changeait de taille. Trouvé par un scénario : un humain ne pouvait pas commencer le chantier devant lequel il venait de tracer.
- 2026-12-24 — **Bâtiments validés. Étape 6, première partie, construite : le laboratoire et l'armurerie** (à valider). `chimie.ts`, `arme.ts` (lois pures, testées), `fiole.ts`, `armurier.ts` ; verre, cendre, acier, sel, eau de mer ; lois « ebullition » et « electrons » ; scénarios `labo`, `distiller`, `armurerie`, `epee`, `forger`. Trouvé en regardant les images : l'épreuve sortait du cadre, l'acidité passait sous les boutons, la fiche du laboratoire s'écrasait en portrait. Trouvé par les tests : le critère de rupture des lames, trop sévère, refusait de vraies épées ; il suit maintenant l'effort au talon de la lame. Explosifs et fusil : sous-étape suivante, proposée.
- 2026-12-24 — **Laboratoire et armurerie validés par le fondateur.** La seconde partie de l'étape 6 (explosifs et fusil) n'est pas commencée : aucun code écrit.
- 2026-12-24 — **Étape 6, seconde partie, construite : les armes à feu et les explosions** (à valider). `tir.ts`, `tirs.ts`, `explosion.ts` (lois pures, testées), `fracas.ts` (dessin) ; pierre d'orage (matière inventée), balles, charge, quatre armes ; gestes `feu` et `recharger`, l'autre main vient d'elle-même sous l'arme ; scénarios `tirer`, `exploser`, `canon`. Trouvé en regardant les images : la main gauche restait en l'air, une arme remplacée restait suspendue, la terre du cratère retombait en tours. Trouvé par un scénario : la charge s'éteignait sans éclater ; un canon qui éclatait ne blessait personne.
- 2026-12-24 — **Armes à feu et explosions relues, puis améliorées à la demande du fondateur** (à valider). `son.ts` (deux lois testées : distance, air) ; scénario `choisir`. Trouvé en regardant les images : en portrait, l'œil écarté laissait le corps hors de l'écran, et le menu touchait les places rapides.
- 2026-12-24 — **Le fondateur demande, avant l'étape 7, de refaire les mouvements, la vue, la prise en main et les armes** (§7 quinquies). Position assise et coucher sur le dos retirés, lit façon Minecraft, armes en pièces démontables ; travail montré d'abord en artefacts. Rien n'est encore construit.
- 2026-12-24 — **Partie 1 du §7 quinquies construite en artefact : le personnage** (à valider). `personnage.html` : jouer sur un parcours, ou regarder chaque mouvement au ralenti. Trouvé en regardant les images : le saut lancé emportait le corps deux mètres devant lui-même ; un pas dessiné à la main n'avance pas régulièrement et glisse (relu au rythme du pied qui porte). Tests : `tests/conduite.test.ts`, `e2e/personnage.cjs`.
- 2026-12-24 — **Le personnage, deuxième essai** (à valider), d'après les retours du fondateur : reculer et aller de côté face au regard, œil libre, nouvelle posture baissée, jambes ramenées à plat ventre, élan plus vif, manche à bord franc, deux vues refaites. Source ajoutée : 100STYLE (CC BY 4.0). Trouvé en regardant les images : en levant les yeux, l'œil passait sous la tunique (il ne descend plus sous la taille) ; par ses yeux, en se penchant, on voyait l'intérieur de sa poitrine (l'œil s'avance) ; en rampant, une jambe restait en l'air.
- 2026-12-24 — **Le personnage, troisième essai** (à valider). Le recul en course jouait la capture 1,8 fois trop vite : les allures suivent maintenant la cadence filmée, et un test le vérifie. Les deux pouces posés ensemble étaient pris pour un pincement et éloignaient l'œil pour de bon.
- 2026-12-24 — **Le personnage, quatrième essai** (à valider) : en diagonale arrière, l'allure se mêlait à celle de la course de côté (près de 3 m/s) ; la cadence est maintenant vérifiée tous les 15°. Les captures baissées gardaient la tête penchée de 38° : le cou se redresse.
- 2026-12-24 — **Le personnage, cinquième essai** (à valider) : la position à plat ventre refaite de bout en bout. L'ancienne reptation, un dessin mêlé à 50-85 % à la pose allongée, n'avait plus aucun appui. La base CMU, balayée en entier, n'a pas de reptation ; celle d'ACCAD en a. Son squelette d'homme n'est pas droit dans sa pose de construction : on part de la même personne filmée debout. En se couchant, les mains posées ne bougent plus, c'est le corps qui se porte en avant (`Prise.glisse`).
- 2026-12-24 — **Le personnage, sixième essai** (à valider) : ramper de côté sans se tourner, épaules, genoux et douceur. La brusquerie venait d'un coude qui sautait d'un côté à l'autre du bras en une image (6,4 m/s, 1,6 maintenant) ; on ne le voyait pas en regardant des images espacées, il a fallu mesurer la vitesse de chaque articulation. Un test le garde.
- 2026-12-24 — **Le personnage entre dans le monde, avec son lit** (à valider). L'ancienne conduite est retirée partout (`neuf`, `ELAN`, `VIRAGE`), avec la position assise par terre, le bouton « se coucher » et quatre mouvements devenus inutiles. Premier lit abordé par le bout : le corps glissait d'un mètre sur le dos pour atteindre l'oreiller ; il s'assoit maintenant au bord et pivote autour de ses hanches.
- 2026-12-25 — **Dessin des armes, premier essai** (§7 quinquies, partie 3, à valider) : sept armes originales faites de pièces, `src/style/arsenal.ts` et `armes.html`.
- 2026-12-25 — **Dessin des armes validé ; l'atelier des armes, premier essai** (à valider) : démonter, remonter, entretenir, voir au travers, essayer.
- 2026-12-25 — **L'atelier des armes validé ; le personnage armé, premier essai** (§7 quinquies, partie 2, à valider). `maintien.ts` (où est l'arme, où vont les mains et l'œil), `enmain.ts` (l'arme que l'on voit), `porteur.ts` (sortir, viser, tirer, recharger, ranger). Trouvé en mesurant les paumes : couché, le bras gauche n'atteignait pas le bois ; la main se rapproche. Les hausses de la mitraillette et du fusil d'assaut étaient pleines : un cran et un guidon, pour voir au travers.
- 2026-12-25 — **Le personnage armé : premier essai refusé, les armes courtes refaites** (§7 quinquies, partie 2, à valider). Bras capturés gardés tels quels, doigts fermés au contact, étui et poche à la ceinture, dégainé d'une vraie personne, recharge complète. Leçon : vérifier les paumes et des images espacées ne suffit pas ; il faut regarder le geste entier, image par image, de près, des deux points de vue, et mesurer les articulations.
- 2026-12-25 — **Le personnage armé : deuxième essai refusé, mains et maniement refaits** (§7 quinquies, partie 2, à valider). `outils/mains.py`, `outils/maniement.mjs`, `maniement.bin`, `maniement.ts`, `courte.ts`. Leçon : partir de l'arme et poser les deux mains sur elle, puis chercher les bras ; l'inverse tordait poignets et épaules. Et chercher des données faites pour le geste précis avant d'en adapter d'autres.
- 2026-12-25 — **Le personnage armé : troisième essai refusé, prise et posture refaites** (§7 quinquies, partie 2, à valider). `empoigne.ts`, `Courte.prise`, `Courte.ramasser`. Leçons : regarder de vraies photos avant de juger une main, sous le même angle ; ne pas recopier les doigts d'une autre main sur une autre arme, les refermer jusqu'au contact ; vérifier que l'outil d'essai montre bien ce que l'on croit (il changeait le mouvement, pas le corps).
- 2026-12-25 — **Le personnage armé : quatrième essai refusé, bras repris de l'animation** (§7 quinquies, partie 2, à valider). `Courte.lireModele`, `tendre(…, suit)`, `BASSE`, `SOUS`. Leçons : faire l'inventaire de toutes les animations d'une bibliothèque avant de calculer une pose ; comparer nos angles (coude, avant-bras, poignet) à ceux de l'animation ; les essais « à plat ventre » mesuraient un corps encore debout (il met plus de trois secondes à se coucher).
- 2026-12-25 — **Le personnage armé : cinquième essai repris, règle « deux corps ne se traversent pas »** (§7 quinquies, partie 2, à valider). `outils/saisie.ts`, `outils/prises.ts`, `prises.json`, `recharge.ts`, ressorts de `porteur.ts`, normales de `feuille.ts`. Leçons : une prise se calcule contre la vraie peau, pas contre un profil ; repartir de plusieurs poses, sinon le calcul se bloque (un pouce levé) ; une main en route n'impose pas son poignet au coude ; regarder les dix corps, pas un seul.
- 2026-12-25 — **Essai Blender : un corps lisse et ses gestes au pistolet** (§7 quinquies, partie 2, à juger). `outils/blender/`, `lisse.ts`, `courbes.ts`, `corps-lisse.bin`, `gestes-blender.json` ; comparaison côte à côte dans `personnage.html#blender`. Le jeu garde l'ancien corps tant que le fondateur n'a pas tranché. Leçons : un geste par ses yeux se regarde aussi (l'œil passait dans l'épaule pendant le dégainé) ; vérifier l'heure d'une image avant de la juger.
- 2026-12-25 — **Essai d'un personnage tout fait, le barbu de Microsoft Rocketbox** (§7 quinquies, partie 2, à juger). `outils/blender/rocketbox.py`, `barbu.bin`, `barbu.webp`, `Lisse` avec images, `Mene.autre` et `Mene.plie`, `personnage.html#barbu`. Leçons : un personnage du commerce se branche en renommant ses os et en ramenant son repos au nôtre, sans refaire un seul mouvement ; des habits épais repoussent l'étui et le chemin de l'arme ; une photo ramenée à une couleur par facette s'accorde au papier plié.
- 2026-12-25 — **Style plié validé pour tous les personnages ; vêtements indépendants et jeu à plusieurs notés** (§7 quinquies partie 2, §7 sexies). Aucun code changé. À décider : la place du jeu à plusieurs dans l'ordre.
- 2026-12-25 — **Priorité changée par le fondateur : le FPS entre amis d'abord** (§7 septies, six étapes, plan à valider). Grandes armes, son, corps abîmables, décor abîmable, se voir en ligne, partie en VS. Raccourci proposé : un terrain fermé, sans attendre la sauvegarde du monde. Aucun code changé.
- 2026-12-25 — **Règles de la partie en VS décidées** (§7 septies) : élimination, libre choix des armes, équipes avec sauvetage, village en ruine, une loi qui change à chaque manche. Étape 1 pas encore lancée. Aucun code changé.
- 2026-12-25 — **Ravitaillement, équilibre des armes et fin de manche décidés** (§7 septies). Aucun code changé.
- 2026-12-25 — **Grande vision notée** (§7 octies) : histoire qui naît toute seule, grandes batailles de l'Antiquité au contemporain, Lune. Ordre à valider. Aucun code changé.
