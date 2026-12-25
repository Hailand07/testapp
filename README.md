# AXIOME

Un monde ouvert où les lois de l'univers se voient à l'œil nu : le système solaire à l'échelle vraie, qu'on parcourt d'un seul zoom jusqu'au sol de la Terre. Chaque loi est **visible, modifiable et écrite en équation**, et ses effets sur la Terre se voient en direct.

- Vision et plan : [`VISION.md`](./VISION.md)
- Règles de travail : [`CLAUDE.md`](./CLAUDE.md)
- L'ancienne application de boutique (Flask) est rangée dans [`archive/boutique-flask/`](./archive/boutique-flask/).

## Démarrer (sur ordinateur)

```bash
npm install
npm run dev          # http://localhost:3000
```

## Vérifier

```bash
npm run lint         # contrôle des types
npm test             # lois physiques vérifiées par le calcul
npm run test:e2e     # ouvre le site dans Chromium et vérifie l'affichage
```

## État

### L'univers (page d'accueil)

- ✅ Phase 1 — L'univers et ses lois : Soleil, neuf planètes et Lune qui s'attirent tous ; zoom continu du système solaire au sol ; œil des lois (nombres à glisser dans l'équation) ; effets sur la Terre en direct (année, lumière, saisons, température, glace, pesanteur, saut), comparés au monde réel.
- ✅ Phase 2, étape 1 (validée le 2026-12-22) — Le globe et le vrai relief : la Terre pliée en facettes, avec ses vraies montagnes et ses fonds marins, de l'espace jusqu'aux pieds du Marcheur ; deux regards (habillé, Axiome) ; niveau de la mer et refroidissement par l'altitude modifiables.
- ✅ Phase 2, étape 2 (validée le 2026-12-22) — L'eau et le climat : la pluie sort des lois (air qui monte et retombe, vents tournés par la rotation, vapeur, montagnes, mousson), donc les déserts aussi ; les rivières suivent la pente du vrai relief, creusent leur vallée, remplissent les lacs ou s'assèchent. En Axiome, vents et pluie en traits ; au sol, il pleut ou il neige. Changer une loi recalcule tout en une à deux secondes. Modèle simplifié : l'Amazone y coule trop peu, le Nil et le Murray trop fort.
- ✅ Phase 2, étape 3 (validée le 2026-12-22) — L'herbe et les arbres : une plante est faite de lumière et d'eau ; l'arbre tient là où il gagne de quoi payer son bois et boire, sinon l'herbe garde la place. Forêts, savanes, prairies, toundra et limite des arbres en montagne sortent de là, sans être dessinées. Le temps va jusqu'à un an par seconde : on voit une graine devenir arbre. Modèle simplifié : pas de sols différents, ni feu, ni animaux, ni champs.
- ✅ Phase 2, étape 4 (validée le 2026-12-22) — Le ciel et la mer bougent : le vent change d'heure en heure et soulève les vagues (hauteur, longueur et rythme calculés) ; tempêtes et cyclones naissent sur la mer chaude ; les nuages viennent du calcul de la pluie et renvoient la lumière ; les rivières montent et s'élargissent selon les saisons. Modèle simplifié : le temps qu'il fait est tiré d'un hasard fixé d'avance, réglé par les vents, la pluie et la chaleur calculés ; ce n'est pas une prévision.
- ✅ Exploration libre : la vue ne dépend plus du Marcheur. On zoome là où pointe la souris (ou les doigts), on fait glisser ou on lance le sol, jusqu'au ras du sol et par-dessus les pôles. Le Marcheur dort à sa place ; on revient en lui seulement si on le demande.
- ✅ Phase 2, étape 5 (validée le 2026-12-22) — Le Marcheur marche : il marche, court et saute sur les facettes mêmes qu'on voit. À chaque instant on additionne ses forces (poids, réaction du sol, frottement, vent, eau, tronc) et le reste en découle : il glisse quand tan θ dépasse l'adhérence, tombe d'une falaise, patine sur la glace, est emporté par un cyclone, flotte si l'eau monte. Son allure vient de la pesanteur. Il s'arrête devant une eau plus haute que la taille. La vue ne l'accompagne que si on est allé le retrouver, et jusqu'à ce qu'on reparte explorer. Simplifié : il ne se blesse pas, ne se fatigue pas et ne sait pas nager (il barbote).
- ✅ Phase 2, étape 6 (validée le 2026-12-22) — L'érosion au fil du temps : autour de la Terre, le temps va jusqu'à un million d'années par seconde. L'eau emporte la terre des montagnes, la pose dans les plaines, comble les lacs et fait avancer les deltas ; la croûte allégée remonte ; la pluie suit le nouveau relief. Usure des versants et remontée de la croûte modifiables ; « Retrouver le relief d'aujourd'hui » dans l'œil des lois. Simplifié : l'usure se calcule par régions de 37 km ; rien ne soulève de nouvelles montagnes (pas de plaques), ni glaciers, ni vent qui use ; les fleuves gardent leur tracé ; au-delà d'un an par seconde, les astres restent à la même date.
- 🔨 Phase 2, étape 7 — Les courants marins (à valider) : le vent pousse la mer, la rotation l'enroule en grands anneaux serrés contre l'est des continents (Gulf Stream, Kuroshio), l'eau froide remonte devant le Pérou, et l'eau froide et salée plonge au nord de l'Atlantique en tirant derrière elle l'eau chaude des tropiques. La mer porte ainsi la chaleur : l'Irlande est plus douce que Vancouver, Lima plus fraîche et moins arrosée (encore trop : c'est une faiblesse du modèle). Vus de haut, les courants sont de longs fils sur la mer. Prise du vent et eau qui plonge modifiables. À la côte, la mer bouge maintenant jusqu'au sable : lames rangées le long du rivage, ressac, houle venue du large. Simplifié : cases de 185 km, moyenne de l'année ; la quantité d'eau qui plonge est donnée, l'endroit est calculé.
- 🔨 Phase 2, étape 8 — L'œil des lois sur le sol (à valider) : clic droit (ou doigt posé) sur un lieu de la Terre. Le panneau dit ce que c'est (désert, forêt, plage, rivière, mer…), puis remonte les causes ; chacune porte sa loi, modifiable sur place, et le lieu change de nom si la loi en fait autre chose. Un trait fin montre le chemin d'une goutte tombée là, jusqu'à la mer, un lac fermé ou le sable qui la boit. Les nuages se replient tant que l'œil est ouvert. Simplifications : une seule raison est donnée pour la pluie, la plus forte ; une goutte va à la vitesse de l'eau, sans s'arrêter dans le sol ni dans les lacs traversés.
- 🔨 Phase 3, étape 1 — Le corps de la gazelle (à valider) : mêmes lois de marche que le Marcheur, d'autres chiffres. Son cœur, ses poumons, sa panse et sa graisse suivent des lois d'échelle modifiables ; elle court à 80 km/h, s'essouffle, broute, boit, et meurt de faim ou de soif. On peut la devenir. En Axiome, on voit ses organes et son cœur rouge battre au vrai rythme.
- ✅ Phase 3, étape 2 — L'herbe s'use et repousse : chaque touffe est une réserve. La gazelle la raccourcit, puis va vers une meilleure ; l'herbe repousse de ses feuilles, jamais plus que ce que la lumière et la pluie donnent, et attend quand il fait trop sec ou trop froid. Clic droit sur un pré brouté : ce qu'il en reste et quand il sera refait.
- ✅ Phase 3, étape 3 — Sa tête : elle ne sait que ce qu'elle voit, entend ou sent, et son besoin le plus pressant décide. Tu marches vers elle : elle se fige et te regarde ; tu cours : elle fuit. Assoiffée, elle cherche l'eau par la vue, l'odeur que porte le vent, le souvenir, ou en descendant. En Axiome, un trait va d'elle à ce qu'elle perçoit.
- ✅ Phase 3, étape 4 (validée le 2026-12-22) — Le troupeau et les générations : une douzaine de gazelles au départ, chacune avec son corps, son âge et ses gènes. Elles restent ensemble, se transmettent la peur par la vue, font des petits qui leur ressemblent à peu près, vieillissent et meurent. Leur nombre n'est réglé nulle part : l'herbe en décide. Touche une autre gazelle pour devenir celle-là. Une colline cache, un tronc se contourne, un homme calme finit par être toléré ; loin de toi, elles vivent encore.
- ✅ Phase 3, étape 5 — Le lion (validé le 2026-12-22) : touche L, un clan arrive. Une lionne laissée seule contourne le vent, rampe dans l'herbe, se fige quand la gazelle lève la tête, puis charge. Rien ne décide du résultat : elle part plus fort, la gazelle court plus vite et plus longtemps. Seule, elle a réussi 9 chasses sur 66 ; à deux, 17 sur 66. Une proie tenue à la gorge manque d'oxygène et se débat ; ses cornes blessent. Une plaie assombrit une facette, saigne, ralentit, puis se ferme. Aucun point de vie. Le nombre de lions suit leurs prises. Simplifié : un seul clan au monde, sans voisins ; il vit de 25 à 90 ans, puis s'éteint.
- ✅ Phase 3, étape 6 — Le criquet, l'abeille, le poisson (validée le 2026-12-23) : touches C, B, O. Des corps froids, qui vivent au rythme de l'air ou de l'eau. Le criquet mange, saute et vole ; serrés, ses semblables partent en nuée. L'abeille boit le nectar, rentre au nid, dit aux autres où aller, et porte le pollen : sans elle, le bosquet s'éclaircit. Le poisson est porté par l'eau, nage en banc et respire l'oxygène dissous : une eau trop chaude l'étouffe. Leurs lois se changent dans l'œil des lois.
- 🔨 Phase 3, étape 7 — L'équilibre (à valider) : quatre troupeaux voisins autour du tien, et quinze clans dès que tu appelles les lions. Les jeunes s'en vont chez les voisins, une terre vidée se repeuple, et chaque départ est un vrai individu. Va voir un pré voisin et touche une gazelle : son troupeau devient celui que tu suis. Vingt mondes laissés seuls 300 ans, avec les cinq espèces : aucune ne s'est éteinte.
- En cours (VISION §7 quinquies) : refaire les mouvements, la vue et la prise en main, puis les armes. Fait : le personnage à main libre (validé, page d'essai `personnage.html`) est dans le monde, et l'on dort dans un lit que l'on fabrique (à valider). Ensuite : le dessin des armes, leur atelier, le personnage armé. L'atelier des armes, à démonter, entretenir et essayer (`armes.html`), est validé. En cours d'essai (sixième essai) : le personnage armé (`personnage.html`), dont les mains ne traversent jamais l'arme et qui porte, vise, tire et recharge ces armes, debout, baissé ou à plat ventre. Ensuite, le tout entre dans le monde. À juger : l'essai Blender, corps lisse et gestes du pistolet, à côté de l'actuel (`personnage.html#blender`). Style des personnages choisi : plié (`personnage.html#barbu`) ; ensuite, leurs vêtements séparés du corps. **Priorité : un FPS entre amis** (VISION §7 septies) : grandes armes, son, corps et décor abîmables, se voir en ligne, partie en VS. Le personnage armé se refait en deux temps : le pistolet et le barillet d'abord (à valider), les armes longues ensuite.
- Suite (les fondements d'abord, demande du fondateur) : le Marcheur, qui est le joueur, puis la survie en prenant forme humaine (VISION §7 bis). Terrain d'essai, validé : `marcheur.html` (mouvements repris de captures de vraies personnes, élan et poids du corps, neuf humains redessinés à choisir par leur portrait, vêtements en vraies étoffes simulées, boutons ronds sombres et transparents). Mouvements, humains et boutons validés ; l'attaque dépend de ce que tient la main (poing, pierre, couteau, lance, arc et ses flèches), un appui long fait viser. **Le Marcheur dans le monde, validé** ; on entre dans son corps et on le quitte d'un seul bouton, l'exploration du sol au système solaire reste telle quelle. **Survie, étapes 1 à 3, validées : prendre forme humaine, récolter et porter** (sac, branches, pierres, fibres, fruits que l'on mange), **fabriquer et faire du feu** (outils tirés des propriétés des choses, arbres que l'on abat, feu qui chauffe, éclaire, brûle et court dans l'herbe sèche) ; plus aucun pouvoir, un corps qui a froid, soif, sommeil, qui se blesse et meurt pour de vrai, avec une barre de vie, des jauges et des effets sur les bords de l'écran ; on ne redevient le Marcheur qu'en dormant ou en mourant. Voir [`VISION.md`](./VISION.md).
- ✅ **Les formes libres et l'effondrement** (validé) : la table de dessin (touche K, équerre dans les pouvoirs du Marcheur, à l'établi pour un humain). On trace barres, planchers et cordes de face, de profil ou de dessus, on tourne autour en volume ; l'assistant compte les matières et dit combien la forme porte ; « Essayer » la charge jusqu'à la rupture. Le plan se pose ensuite en traits devant soi ; le Marcheur bâtit d'un coup, l'humain pièce par pièce, avec des étais. On marche sur un pont, on s'assoit sur un tabouret, et ce qui est mal fait s'effondre. Deux exemples : un tabouret (170 kg), un pont en treillis (370 kg).
- ✅ **L'établi et l'inventaire** (validés le 2026-12-23) : en humain, bâton + corde + bûche dans le sac → un établi, monté pièce par pièce sur le vrai sol. On y fend des planches, on y polit, on y ajuste et on y affûte. Dix planches et deux cordes → un coffre de 50 litres. Sac (I) : grille, fiche, objet que l'on tourne ; touches 1 à 4 pour ce que l'on garde à portée de main.
- ✅ **Le sous-sol** : sous chaque lieu, de vraies couches (terre, sable, argile, roche altérée, puis la roche de la carte mondiale), et l'eau. Une pierre, un bâton et une corde font une **pioche** : tenir l'appui creuse là où l'on regarde. La terre sortie fait un tas, se ramasse et se verse. On descend dans une tranchée, on se baisse dans une galerie, le jour diminue. Une paroi trop haute s'éboule, une voûte trop large tombe et blesse ; des étais faits à la table de dessin la portent. La roche résiste et use la pioche ; le Marcheur, lui, en fait naître une dans ses pouvoirs et ouvre tout. L'œil des lois lit ce qu'il y a sous les pieds, jusqu'au centre de la Terre.
- ✅ **L'argile, les minerais, le four et la forge** : des filons de cuivre, d'étain, de fer, de houille et d'or traversent la roche là où la géologie le permet ; des morceaux affleurent au-dessus. L'argile se modèle en brique ou en pot. Des pierres et de l'argile font un four, des briques et un soufflet une forge. La température n'est jamais écrite d'avance : elle vient du combustible, de l'air et des murs. Sans soufflet, le cuivre ne coule pas ; pressée, une brique mouillée éclate. Le métal rouge se bat : couteau, lance, hache ou pioche de cuivre, de bronze ou de fer. Un pouvoir du Marcheur fait naître les ateliers pour essayer.
- ✅ **Les bâtiments** : une table d'architecte (touche U, ou le pouvoir « maison » au doigt) pour dessiner un plan coté et le voir aussitôt en 3D : murs de terre, pierre, brique ou rondins, portes, fenêtres, planchers, toits, escaliers, trois niveaux. Elle compte la matière, dit quel vent le bâtiment supporte et prévient sans jamais empêcher. Le plan se pose en traits sur le terrain, le soubassement suit la pente. Le Marcheur bâtit d'un coup ; un humain apporte la matière et monte assise par assise. Murs, linteaux, poutres et sol portent ou cèdent selon le calcul : ôter un mur, creuser dessous ou un vent trop fort, et ça s'effondre.
- ✅ **Le laboratoire et l'armurerie** : du sable et de la cendre fondus au four font du verre ; des planches et du verre, un laboratoire. On y verse ce que l'on porte, on chauffe, on approche une flamme, on plonge deux métaux : l'eau bout plus tôt en altitude, l'eau de mer rend son sel et son eau douce, un acide dissout la pierre verte, le fer se couvre de cuivre, un gaz claque, un courant passe. Un cahier garde ce que l'on a vu, avec l'équation. À l'armurerie (touche H, ou le pouvoir « épée »), on dessine une arme à sa vraie taille : points, fil, matière, épaisseur, manche. Le poids, l'équilibre, le coup et ce qui casserait viennent de la forme ; on l'essaie, puis on la bat à la forge chaude. L'arc aussi. Du fer gardé dans la braise devient de l'acier.
- 🔨 **Les armes à feu et les explosions** (à valider) : deux pouvoirs du Marcheur (le fusil, la bombe) ; l'arme en main, les quatre (pistolet, fusil, mitraillette, tromblon) se choisissent d'un appui en haut de l'écran, ou avec 1 à 4. On les entend, plus tard et plus sourd de loin ; le son se coupe dans le menu. Tenir l'appui vise, lâcher tire ; un bouton (ou Y) recharge. La charge se lance et éclate après deux secondes et demie : cratère, souffle, feu, murs et arbres couchés. En humain, tout part de la pierre d'orage, une matière inventée trouvée dans la roche.
- 🔨 **Aller ailleurs** (à valider) : pouvoir du Marcheur (dessin du globe, ou touche J) ; on touche un point de la Terre, il y est. Toucher les gazelles : il arrive près d'elles, sous le vent.
- 🔨 **Survie, étape 4 — Chasser et se blesser** (à valider) : la flèche entre selon son élan et l'endroit touché, reste plantée ; la bête fuit, saigne, se suit à la piste ; on la dépèce avec une lame, on cuit la viande au bord du feu. Un lion affamé peut t'attaquer ; un feu, un regard ou une lame l'arrêtent ; une plaie se serre avec des fibres.

| Action | Au doigt | À la souris | Au clavier |
|---|---|---|---|
| Changer d'échelle, vers le lieu visé | pincer à cet endroit | molette, la souris sur le lieu | + et − |
| Se déplacer sur la Terre | un doigt qui glisse | glisser | flèches |
| Tourner autour | deux doigts de côté | glisser avec le bouton droit | Maj + flèches |
| Voir les forces d'un astre, choisir un lieu | toucher | clic | |
| Aller sur un astre, descendre au sol | double toucher | double-clic | |
| Revenir dans le corps du Marcheur ; le quitter | rond en haut à droite, ou le toucher | idem | M ou R ; R |
| Devenir la gazelle | la toucher (deux fois si elle est loin) | clic (double-clic si elle est loin) | G |
| Suivre une lionne, la mener | la toucher | clic | L |
| Faire venir les lions ici | appui long sur le sol, puis « Faire venir les lions ici » | clic droit, puis idem | Maj + L |
| Suivre un criquet, une abeille, un poisson, le mener | le toucher | clic | C, B, O |
| Les faire venir ici | appui long sur le sol, puis « Faire venir les criquets (abeilles, poissons) ici » | clic droit, puis idem | Maj + C, B, O |
| Mener la gazelle (plus loin = plus vite) | doigt posé sur elle, puis glisser | bouton gauche sur elle, puis glisser | Z Q S D ; Maj pour courir |
| La faire sauter | la toucher ; ou un second doigt pendant qu'on la mène | clic sur elle | Espace, près d'elle |
| La faire brouter ou boire | la laisser sur l'herbe, ou face à une rivière quand elle a soif | idem | idem |
| Pourquoi elle va ainsi | appui long sur elle | clic droit | Entrée |
| Faire venir la gazelle ici | appui long sur le sol, puis « Faire venir le troupeau ici » | clic droit, puis idem | Maj + G |
| Faire venir le Marcheur ici | appui long sur le sol, puis « Faire venir le Marcheur ici » | clic droit, puis idem | Maj + M |
| L'œil des lois | appui long | clic droit | Entrée |
| Régler le temps, d'une seconde à un million d'années par seconde | tourner deux doigts | Maj + molette | , et . |
| Changer de regard (habillé ↔ traits) | glisser deux doigts de haut en bas | Alt + molette | A |
| Dans son corps : marcher, courir, sauter, voler, prendre, viser… | manche et ronds ; un doigt à droite pour regarder | glisser pour regarder, clic pour agir | Z Q S D, Maj, Espace… (tableau dans VISION §7 bis ; le menu « … » les rappelle) |
| Dessiner une construction (Marcheur ; à l'établi pour un humain) | pouvoirs, l'équerre ; ou l'établi | idem | K |
| Dans son corps : éloigner ou rapprocher l'œil | pincer | molette | |
| Arrêter le temps | | | P, hors du corps (ou Espace, si l'on ne mène pas de bête) |
| Changer une loi | glisser un nombre souligné ; deux touchers : valeur réelle | idem | flèches ; Début : valeur réelle |

Données : orbites du JPL (J2000), altitudes et fonds marins ETOPO 2022 (NOAA NCEI, doi:10.25921/fd45-gt74, domaine public CC0 ; préparés par `outils/eaux.py` puis `outils/relief.py` dans `public/relief/`, 12 Mo dont seuls les carreaux regardés sont chargés), roches : GLiM, Hartmann et Moosdorf 2012 (PANGAEA, [doi:10.1594/PANGAEA.788537](https://doi.org/10.1594/PANGAEA.788537), CC BY 3.0, réécrite en image par `outils/roches.py`), intérieur de la Terre : modèle PREM (Dziewonski et Anderson, 1981), étoiles Hipparcos (via `d3-celestial`, licence BSD ; `scripts/donnees-univers.mjs`).

### L'atelier de la v1 (`/atelier.html`)


- ✅ Étape 0 — fondations : outils, tests, intégration continue, rendu vectoriel transparent, loi des pentes.
- ✅ Étape 1 — Le Vide, refaite selon la référence du fondateur (style « Fil de fer » de la Flotte Hailand, ambiance façon *Sky : les enfants de la lumière*) : environnement gris foncé, sol uni sans grille, volumes voilés à arêtes grises fines, lumière qui suit l'heure (aube, après-midi, soir, nuit) avec ciel en dégradé, brume, ombres douces, étoiles et poussière lumineuse ; caméra libre souris + clavier.
- ✅ Étape 2 — L'Atelier : 9 formes (cube, pyramide, sphère, cylindre, cône, rampe, escalier, trou dans le sol, surface y = f(x, z)) ; choisir d'un clic, poignées tracées comme les arêtes pour déplacer, tourner, étirer ; inspecteur chiffré (dimensions, position, rotation, nom) ; pente de chaque forme comparée à la limite de glissement ; annuler / rétablir ; dupliquer, supprimer ; copier / coller la scène ; scène mémorisée dans le navigateur.
- ✅ Étape 3 — Le Marcheur : un bonhomme bâton façon Alan Becker, tracé avec les mêmes traits que les formes. Il marche, court, saute ; monte les pentes qu'il peut tenir (tan θ ≤ μ = 0,6, soit 31°), bute sur les pentes plus raides, glisse quand il y est posé (a = g (sin θ − μ cos θ)), enjambe les marches de moins de 45 cm, tombe dans les trous (a = g). Un bandeau montre la loi en action, chiffres compris. La caméra le suit.
- ✅ Version téléphone, **en paysage** (format conseillé) : barre des formes à gauche, outils en haut, fiche de la forme à droite, panneau de l'heure derrière le bouton « Heure » ; tenu en hauteur, une invitation à tourner le téléphone (bouton plein écran en paysage là où le navigateur le permet, ou « Rester en hauteur ») ; Marcheur avec manette (pousser à fond pour courir), bouton Sauter et bouton Départ ; poignées plus faciles à saisir au doigt.
- ✅ Étape 4 — Voir l'invisible (sur le Marcheur), racontée façon Alan Becker : un narrateur ne montre que ce qui concerne l'action du moment, qui se dessine puis s'estompe — immobile : P et N qui s'annulent ; il démarre : v et le frottement qui le pousse (f = m a) ; il marche : v seule ; il s'arrête : le frottement qui le freine ; pente : P, N, f qui le retient ; glissade : P, N, f = μ N et ΣF ; saut et chute : P, v et les énergies ; atterrissage : v = √(2 g h). Trace du chemin et trajectoire prévue en pointillés pendant un saut ; courbes v(t) et h(t) des 10 dernières secondes ; maître du temps : pause, ralenti ×¼, retour en arrière tant qu'on appuie.
- ✅ Étape 5 — Le Laboratoire des lois : bouton « Lois ». Chaque loi est une carte, son équation écrite en grand avec ses valeurs : pesanteur (Terre, Lune, Mars, Jupiter, aucune), frottement (glace, bois, béton, caoutchouc), vent, attraction a = k / r², ou loi écrite à la main (accélération aₓ, aᵧ, a_z en fonction de x, y, z, vx, vy, vz, t ; lue par l'analyseur sûr, jamais exécutée comme du code). On la pose **partout**, dans une **bulle** (dôme de verre, son équation au-dessus) ou sur une **forme** ; la plus petite bulle l'emporte. Le Marcheur, sa trajectoire prévue et les **billes** (touche K ou bouton « Bille » : rebonds e = 0,6, roulement) obéissent aux lois du lieu ; le narrateur dit quand la loi change (« même masse, autre poids : P = 97 N au lieu de 589 N »). **Univers parallèle** : un double atténué du Marcheur et des billes vit la même chose avec une autre pesanteur (Lune, Mars, Jupiter, sans pesanteur). Les lois sont gardées dans le navigateur ; tout suit le maître du temps.
- ✅ Étape 6 — Bâtir : trois structures en treillis dans la barre des formes — **pont** (Warren, tablier où l'on marche), **tour** (pylône), **charpente** (fermes et pannes). Chaque barre est calculée à chaque image (méthode des déplacements, K u = F) sous son poids propre (avec la pesanteur et le vent du lieu, étape 5), le poids du Marcheur quand il est dessus et une charge réglable. Sans couleur : aux bouts de chaque barre, des pointes **vers l'extérieur = tirée**, **vers l'intérieur = poussée**, de taille selon l'effort ; déformée exagérée ; fissures au-delà de 70 % ; une barre comprimée qui va flamber se courbe. Rupture en traction (N > f A), par écrasement ou par flambement (F = π² E I / L²), effort repris par les autres barres ; s'il manque un triangle, tout s'effondre et le Marcheur tombe. Matériaux : balsa (maquette), bois, acier ; section des barres. Fiche de la structure : charges, réactions ΣR, barre la plus chargée, « Couper une barre » (clic ou toucher), « Réparer ». L'exemple a un ravin franchi par un pont.
- ✅ Étape 7 — Expériences et défis : bouton « Expériences ». **Cinq expériences célèbres** en un clic, racontées par le narrateur au bon moment (même hors du mode Marcheur) : la plume et le marteau (chute dans le vide et dans l'air épais, t = √(2h/g), vitesse limite g/k), le plan incliné de Galilée (d = ½ a t²), le canon de Newton (jusqu'à l'orbite, v = √(k/r)), l'oscillateur de Hooke (même période quelle que soit l'amplitude), même pont en balsa et en acier sous 2 kN. **Deux défis** : « Dans le trou, avec une seule loi » (bouton « Tirer ») et « Le pont le plus léger » (couper des barres d'un pont de 10 m en balsa puis le traverser ; le meilleur score est gardé). **Partager la scène** : formes, lois et structures dans un lien (`#s=…`), qu'on rouvre en le collant ou en l'ouvrant ; « Revenir à ma scène » rend la scène d'avant les expériences. Le pendule de Foucault n'y est pas : il faudrait faire tourner la Terre, ce que l'univers ne fait pas.
- ✅ Étape 8 — Au-delà : quatre lois nouvelles dans le panneau « Lois » — **champ magnétique** (F = q v × B : les billes chargées tournent), **charge électrique** (a = k / r², repousse ou attire), **fluide** (Archimède : poussée g ρ / ρ_b et freinage ; eau, huile, eau de mer, mercure), **onde** (une ou deux sources, h = A sin(2π r / λ − 2π f t), tracée comme un quadrillage qui ondule) ; lignes de champ fléchées, toujours du même trait. Ces lois n'agissent que sur les billes (le Marcheur est neutre et ne nage pas). Quatre expériences de plus : **deux lunes** (Kepler, T² ∝ r³), **le cyclotron** (même tempo pour toutes les vitesses), **la bille d'acier et le mercure** (Archimède), **les interférences** (Young). **Décrire une scène en français** : « un ravin de 6 m avec un pont en balsa, et la pesanteur de la Lune » construit la scène ; formes et synonymes, tailles et unités, matériaux, places (à gauche, dessus, devant…), lois (Lune, glace, vent fort vers l'est, champ magnétique, bassin de mercure, vagues) ; ce qui n'est pas compris est dit. C'est un lecteur de phrases simple, pas une intelligence artificielle.
- ✅ Règle d'AXIOME — **pour tout corps, toutes ses forces se voient au moment où elles agissent**, comme pour le Marcheur : chaque bille montre sa **vitesse v**, son **accélération a**, son poids P = m g, la réaction N du sol (au rebond aussi, forte et brève), le frottement de roulement, et selon le lieu le vent, l'attraction, F = q v × B, F = q E, la poussée d'Archimède, la traînée, une loi écrite ; chaque flèche naît, suit sa valeur, porte son nom (sur les trois dernières billes lancées) ; au repos, après un moment, tout s'estompe. Les doubles de l'univers parallèle montrent les leurs, plus pâles ; les gravats d'un effondrement montrent leur poids tant qu'ils tombent. Même trait que les arêtes, aucune couleur ; le bouton « Forces » les cache toutes.
- ✅ Narrateur en **sous-titre** : plus de carte, le texte posé sur la scène avec une ombre douce ; après le temps de lire, il se replie et seul le titre reste. La vue reste dégagée.
- Le plan des 8 étapes est terminé. Pistes : sons, performances sur les vieux téléphones, accessibilité, nouvelles expériences.

## Commandes de l'atelier (v1)

| Action | Commande |
|---|---|
| Tourner | clic gauche + glisser |
| Glisser | clic droit + glisser |
| Avancer, reculer | molette |
| Se déplacer | Z Q S D (W A S D en QWERTY) ou flèches |
| Monter, descendre | E, A (Q en QWERTY) |
| Plus vite | Maj |
| Revenir au centre | F |

### Marcheur

| Action | Commande |
|---|---|
| Jouer le Marcheur / revenir à l'Atelier | M ou bouton « Marcher » ; Échap pour construire |
| Marcher (par rapport à la caméra) | Z Q S D (W A S D en QWERTY) ou flèches |
| Courir, sauter | Maj, Espace |
| Revenir au départ | R |
| Pause, ralenti | P, L (ou boutons) |
| Remonter le temps | B maintenu (ou bouton « Retour » maintenu) |
| Forces, trace, courbes | boutons de la barre du haut |
| Lois, univers parallèle | bouton « Lois » |
| Efforts dans les structures | bouton « Efforts » |
| Expériences, défis, partage, décrire une scène | bouton « Expériences » |
| Lancer une bille | K ou bouton « Bille » (devant lui en marchant, depuis la caméra en construisant) |
| Tourner la vue | clic gauche + glisser, molette |

### Sur téléphone (tenu en paysage)

| Action | Geste |
|---|---|
| Tourner la vue | un doigt qui glisse |
| Zoomer, glisser la vue | deux doigts (pincer, glisser) |
| Choisir une forme | toucher ; toucher le vide pour lâcher |
| Ajouter une forme | barre de gauche |
| Heure | bouton « Heure » en haut à droite |
| Marcher | bouton « Marcher », puis le pouce gauche n'importe où sur la moitié gauche : la manette se place dessous (à fond pour courir) |
| Pendant la marche | l'autre doigt, ailleurs sur l'écran, tourne la vue ; deux doigts zooment — indépendant de la manette |
| Sauter, revenir au départ | boutons « Sauter » et « Départ » |
| Forces, trace, courbes, pause, ralenti, retour | barre du haut (« Retour » : garder le doigt appuyé) |

### Atelier

| Action | Commande |
|---|---|
| Ajouter une forme | barre de gauche (elle apparaît au centre de la vue) |
| Choisir une forme | clic ; Échap pour lâcher |
| Déplacer, tourner, étirer | 1, 2, 3 puis tirer les poignées (pas de 10 cm et de 5°) |
| Valeurs exactes | panneau « Forme choisie » |
| Dupliquer, supprimer | Ctrl + D, Suppr |
| Annuler, rétablir | Ctrl + Z, Ctrl + Maj + Z (ou Ctrl + Y) |

Les surfaces acceptent une équation y = f(x, z) en écriture courante (`0,5 × x²`, `sin(x) * cos(z)`, `exp`, `sqrt`, `pi`…). Une formule fausse est signalée en clair, rien n'est exécuté comme du code.

### Ambiance

Le panneau **Ambiance** (en haut à droite) choisit l'aube, l'après-midi, le soir ou la nuit, règle l'heure à la minute près, ou laisse passer le temps (une journée en 6 minutes).

## Mise en ligne (Vercel)

En ligne : **https://axiome-univers.vercel.app** — suit la branche de travail `claude/inspiring-euler-a9mpbt` : chaque envoi la met à jour automatiquement (1 à 2 minutes). Projet Vercel `axiome` (compte « hailand07's projects »), relié au dépôt `Hailand07/testapp` ; Vite, `npm run build`, dossier `dist`. L'adresse https://axiome-amber.vercel.app est celle de la branche de production de Vercel (`main`) : elle garde la version de l'étape 7 tant que `main` n'est pas mise à jour.

## Sources des corps et des mouvements

- Mouvements (marcher, courir, sauter, s'asseoir, se coucher, se relever, ramasser, lancer, frapper, saluer) : captures de vraies personnes, base CMU, usage libre. « The data used in this project was obtained from mocap.cs.cmu.edu. The database was created with funding from NSF EIA-0196217. » Lues dans la copie [una-dinosauria/cmu-mocap](https://github.com/una-dinosauria/cmu-mocap).
- Autres mouvements (nager, voler, danser, applaudir…) : [Quaternius](https://quaternius.com), par [Mesh2Motion](https://github.com/Mesh2Motion/mesh2motion-app), CC0. Refaire le fichier : `node outils/mouvements.mjs <dossier static/assets/human> <cmu-mocap/data>`.
- Les mains sur une arme courte (recul, rechargement) : « heavy pistol animated » et « revolver animated » de [DJMaesen](https://sketchfab.com/bumstrum), CC BY 4.0. Refaire le fichier : `node outils/maniement.mjs <dossier des .glb>`.
- Corps : maillage et formes de [MakeHuman](https://github.com/makehumancommunity/makehuman), CC0. Refaire le fichier : `python -I outils/corps.py <dossier makehuman/data>` (demande `numpy` seulement ; `outils/tete.py` et `outils/dessin.py` portent le dessin des facettes, fait à la main).
- Corps lisse (essai) : [Human Base Meshes](https://download.blender.org/demo/asset-bundles/human-base-meshes/) de Blender Studio, CC0. Outils dans `outils/blender/` (demandent `bpy`).
- Personnage tout fait (essai) : « Male_Adult_05 » de [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox), licence MIT (texte dans `public/corps/LICENCES.txt`). Outil : `outils/blender/rocketbox.py`.

Détail dans `public/corps/LICENCES.txt`.
