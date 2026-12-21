> Archive : vision des étapes 0 à 8 (atelier et laboratoire), remplacée le 2026-12-21 par [`../VISION.md`](../VISION.md). Le journal complet de cette période est en bas.

# AXIOME — l'univers des lois

> Nom de travail, à valider.
> Un monde noir et vectoriel où l'on construit des formes, où l'on fait vivre un petit personnage, et où chaque loi de la physique devient **visible, modifiable et écrite en équation**.

Légende : ✅ décidé · 💡 proposé · ⚠️ à vérifier

---

## 1. La vision en une phrase

**Écrire une loi, et voir l'univers lui obéir. Ou regarder un mouvement, et voir l'équation qui le décrit.**

AXIOME n'est ni un jeu ni un simulateur scolaire : c'est un **laboratoire où l'on marche**. La physique n'y est plus cachée dans un moteur ; c'est un matériau qu'on manipule comme on manipule des formes.

## 2. Ce que tu as demandé (le socle)

| Demande | Traduction dans AXIOME |
|---|---|
| Espace noir, vectoriel | Vide infini, objets en traits lumineux (fil de fer), lueur douce |
| Voir à travers | Tout est transparent : arêtes cachées en pointillés, intérieur visible |
| Créer n'importe quelle forme 3D | Atelier : primitives, trous (soustraction), surfaces définies par une équation |
| Un bonhomme qui marche | Le **Marcheur**, personnage articulé en fil de fer |
| Il escalade si la pente le permet, tombe dans un trou | Contact réel avec les formes : angle, frottement, gravité |
| Voir les lois qui s'appliquent | Flèches des forces, trajectoires, mesures, explication de la loi en direct |
| Entrer une équation et voir le résultat | **Laboratoire des lois** : on tape une formule, le monde obéit |

## 3. Ce que je propose en plus (la version « grande »)

### 3.1 Les lois sont des objets 💡
Chaque loi (gravité, frottement, ressort, attraction, champ électrique, fluide…) est une **carte** que l'on pose :
- **sur tout l'univers** : g = 9,81 partout ;
- **sur une zone** : une bulle où g = 3,71 (Mars), une zone sans frottement, un couloir de vent ;
- **sur un objet** : cette sphère attire tout ce qui l'entoure selon `F = G·m₁·m₂ / r²`.

L'équation s'affiche **sur la loi elle-même**, joliment écrite, et ses paramètres se règlent par curseur ou se réécrivent à la main.

### 3.2 Voir l'invisible 💡
- **Forces** en flèches de simples traits blancs (façon Alan Becker), distinguées par la forme du trait et une étiquette (poids, réaction, frottement, ressort), pas par la couleur.
- **Champs de vecteurs** : une forêt de petites flèches qui montre la direction de la gravité ou du vent en chaque point.
- **Lignes de champ** et **surfaces d'égale énergie**, en transparence.
- **Trajectoire prédictive** : avant de sauter, le Marcheur voit en pointillés où il atterrira.
- **Traces** : chaque objet peut laisser derrière lui le dessin de son mouvement.

### 3.3 Maître du temps 💡
Pause, ralenti ×0,1, accéléré ×10, **retour en arrière**, et une ligne de temps que l'on fait glisser.

### 3.4 Univers parallèles 💡
La même scène côte à côte, avec **une seule loi qui change** : à gauche g = 9,81, à droite g = 1,62 (la Lune). On lance, et on compare.

### 3.5 Le pont équation ↔ monde 💡
- **Dans un sens** : tu écris `z = sin(x)·cos(y)` et la surface apparaît ; tu écris `F = −k·x` et le ressort existe.
- **Dans l'autre sens** : tu touches un objet en mouvement, et AXIOME affiche ses équations (position, vitesse, énergie) **avec les vraies valeurs**, et trace ses courbes x(t), v(t), E(t).

### 3.6 Le Marcheur a un corps 💡
Il a une masse, une force, une endurance. Il pousse une caisse (frottement), porte un objet (son centre de gravité bouge), lance une balle (trajectoire), et il **dit pourquoi** il ne peut pas monter : « pente 38° > limite 31° (μ = 0,6) ».

### 3.7 Bâtir et faire tenir (lien direct avec l'architecture) 💡
Assembler poutres, poteaux et dalles, puis voir les efforts : sans couleur ni trait épaissi (décision du fondateur), des pointes aux bouts des barres — vers l'extérieur : tirée, vers l'intérieur : poussée —, de taille selon l'intensité. Au-delà de la résistance du matériau, ça fissure et ça s'effondre. C'est la statique de tes cours, en 3D et en direct.

### 3.8 Expériences et défis 💡
- **Bibliothèque d'expériences célèbres**, ouvertes en un clic : plan incliné de Galilée, canon de Newton (jusqu'à l'orbite), pendule de Foucault, chute dans le vide (plume et marteau).
- **Défis** : « amène la bille dans le trou avec un seul ressort », « construis un pont de 10 m qui porte le Marcheur ».

### 3.9 Plus tard : décrire en français 💡
« Mets une pyramide de 5 m, une gravité lunaire, et une balle qui rebondit dessus » → la scène se construit. Cela demande un accès à une IA (clé d'API) : à décider le moment venu.

## 4. Ce qui est possible, honnêtement

| Domaine | Niveau |
|---|---|
| Mécanique : chute, pentes, frottement, chocs, ressorts, pendules, orbites | ✅ Complet, temps réel |
| Forces et champs écrits par l'utilisateur | ✅ Le cœur du moteur |
| Surfaces et formes définies par équation | ✅ |
| Statique des structures (efforts, rupture) | 💡 Faisable, simplifié (treillis et poutres) |
| Ondes, électromagnétisme, fluides | ⚠️ Modules dédiés, simplifiés |
| Relativité, quantique | ⚠️ Visualisations de cas précis, pas un simulateur général |

« N'importe quelle équation » veut dire : **n'importe quelle loi de mouvement** (force, champ, contrainte, paramètre). C'est déjà immense.

## 5. Architecture technique 💡

- **Application web** : s'ouvre sur ordinateur et téléphone, sans installation.
- **TypeScript + Vite** : code solide et rapide à recharger.
- **Three.js** : rendu 3D « fil de fer » (volumes voilés, arêtes fines), ciel, brume et ombres douces.
- **Le Marcheur** : contrôleur maison par rayons (`src/marcheur/controleur.ts`), plus lisible et entièrement testé ; ses lois sont écrites en clair (`src/marcheur/lois.ts`). **Rapier** (moteur physique en WebAssembly) reste prévu pour les objets qui roulent, tombent et s'empilent (étapes 4 et 6).
- **Noyau des lois** (écrit par nous) : à chaque pas de temps, il calcule les forces écrites par l'utilisateur et les applique aux objets. L'intégration est précise, à pas fixe.
- **math.js** : lit et calcule les formules, **sans exécuter de code arbitraire**.
- **KaTeX** : affiche les équations joliment.
- **Une scène = un fichier JSON** (formes, lois, réglages) : sauvegarder, recharger, partager.
- **Tests** : Vitest (lois et calculs vérifiés contre les résultats connus : période d'un pendule, portée d'un tir…) et Playwright (parcours réels, écran de téléphone).
- **Mise en ligne** automatique à chaque version (Vercel ou GitHub Pages, à choisir).

Organisation du code :

```
src/
  rendu/        affichage vectoriel, caméra, style
  monde/        formes, scène, sauvegarde
  physique/     Rapier + noyau des lois
  lois/         bibliothèque de lois et analyseur d'équations
  marcheur/     personnage, animation, commandes
  visualisation/ flèches, champs, traces, courbes
  temps/        pause, ralenti, retour arrière
  interface/    panneaux, atelier, laboratoire
  experiences/  scènes prêtes et défis
```

## 6. Le plan, étape par étape

Chaque étape donne quelque chose de **jouable**, que tu valides avant la suivante.

| # | Étape | Ce que tu obtiens |
|---|---|---|
| 0 | **Fondations** | Dépôt propre, outils, tests, mise en ligne automatique, page noire en ligne |
| 1 | **Le Vide** | Espace noir, grille qui s'efface au loin, caméra libre, style des traits validé |
| 2 | **L'Atelier** | Créer, déplacer, tourner, redimensionner les formes ; trous ; surfaces par équation ; annuler ; sauvegarder |
| 3 | **Le Marcheur** | Il marche, saute, grimpe ou glisse selon la pente, tombe dans les trous ; clavier et joystick tactile |
| 4 | **Voir l'invisible** | Flèches des forces, traces, trajectoire prédictive, mesures, courbes, maître du temps |
| 5 ✅ | **Le Laboratoire des lois** | Écrire ses lois, les poser sur l'univers, une zone ou un objet ; univers parallèles |
| 6 ✅ | **Bâtir** | Structures, efforts en couleurs, rupture et effondrement |
| 7 ✅ | **Expériences et défis** | Bibliothèque d'expériences célèbres, défis, partage de scènes |
| 8 ✅ | **Au-delà** | Ondes, électromagnétisme, orbites, fluides ; décrire une scène en français |

**Premier jalon impressionnant : étapes 0 à 3.**
**Ce qui rend AXIOME unique : étapes 4 et 5.**

## 7. Décisions à prendre

1. Le nom : AXIOME ou un autre.
2. ~~L'appareil principal~~ → ✅ **ordinateur** (décidé le 2026-12-20), puis **téléphone en paysage aussi** (décidé le même jour).
3. ~~Le contenu actuel du dépôt~~ → ✅ rangé dans `archive/boutique-flask/`.
4. ~~La mise en ligne : Vercel ou GitHub Pages.~~ Décidé le 2026-12-20 : **Vercel**, https://axiome-univers.vercel.app (suit la branche de travail à chaque envoi).
5. ~~Le style~~ → ✅ style « Fil de fer » de la Flotte Hailand + lumière atmosphérique façon *Sky : les enfants de la lumière*, qui varie avec l'heure (décidé le 2026-12-20).

## Journal

- 2026-12-20 — Création de la vision et du plan.
- 2026-12-20 — Étape 0 terminée : Vite + TypeScript + Three.js, rendu vectoriel transparent (arêtes cachées en pointillés), loi des pentes `tan θ ≤ μ` codée et testée, test de bout en bout dans Chromium, intégration continue GitHub Actions. Mise en ligne automatique : en attente du choix Vercel / GitHub Pages.
- 2026-12-20 — Étape 1 terminée : grille infinie à fondu (lignes 1 m et 10 m, axes colorés), caméra libre (souris + Z Q S D / flèches, A/E, Maj, F), traits épais avec lueur, panneau de style (4 palettes dont « par forme », épaisseur, arêtes cachées, voile, lueur, grille) mémorisé dans le navigateur. Style refusé par le fondateur (néon sur noir) : remplacé le jour même, voir ligne suivante.
- 2026-12-20 — Étape 1 refaite : style « Fil de fer » de la Flotte (fond gris foncé, volumes voilés, arêtes grises fines, sol uni sans grille) et cycle du jour façon *Sky* (aube, après-midi, soir, nuit ; ciel en dégradé, brume, soleil puis lune avec ombres douces, étoiles, poussière lumineuse ; temps qui passe en option). Grille et panneau de style retirés. 20 tests unitaires, 9 vérifications dans le navigateur.
- 2026-12-20 — Étape 2 terminée : l'Atelier. 9 formes dont le trou (le sol est percé) et la surface par équation (mathjs sécurisé, messages d'erreur en français, exemples en un clic, pente la plus forte mesurée) ; sélection au clic, poignées déplacer / tourner / étirer avec pas, inspecteur chiffré, pente de chaque forme vs limite du Marcheur ; annuler / rétablir, dupliquer, supprimer, copier / coller la scène, sauvegarde automatique. 43 tests unitaires, 17 vérifications dans le navigateur. Reste à voir plus tard : soustraire une forme d'une autre (creuser un cube), aujourd'hui seul le sol se creuse.
- 2026-12-20 — Correction du style : plus aucune flèche de couleur. Les poignées sont redessinées en simples traits blancs (flèches ouvertes, cercles, petits cubes en fil de fer), comme les arêtes des formes, façon animations d'Alan Becker ; la forme choisie s'éclaire en blanc. 43 tests unitaires, 17 vérifications dans le navigateur.
- 2026-12-20 — Correction : les poignées et la forme choisie n'ont plus aucune surbrillance ni trait épaissi ; tout est tracé exactement comme les arêtes des formes (même épaisseur, même teinte qui suit l'heure).
- 2026-12-20 — Étape 3 terminée : le Marcheur, bonhomme bâton façon Alan Becker (tête ronde, membres d'un seul trait, mêmes traits que les formes, visible en atténué derrière les volumes, ombre douce). Marche, course, saut à 1 m ; monte si tan θ ≤ μ = 0,6 (31°), bute au-delà, glisse posé sur une pente raide avec a = g (sin θ − μ cos θ), enjambe les marches < 45 cm, tombe dans les trous ; attitudes fluides (marche, course, poussée, glissade, saut, chute aux bras qui battent). Bandeau de la loi en direct ; caméra qui le suit ; touche M, R pour revenir. Choix technique : contrôleur maison par rayons au lieu de Rapier pour lui (Rapier gardé pour les objets). 55 tests unitaires, 25 vérifications dans le navigateur.
- 2026-12-20 — Version téléphone : mise en page sous 760 px (barres qui défilent au doigt, panneau de l'heure replié derrière un bouton, fiche de la forme en bas), champ de vue élargi en écran vertical, résolution limitée à 1,5 pour la fluidité ; Marcheur à la manette tactile (vitesse selon la poussée, course à fond), boutons Sauter et Départ ; prises des poignées élargies au doigt. 35 vérifications dans le navigateur, dont 8 sur un iPhone simulé.
- 2026-12-20 — Téléphone : le format **paysage** devient la référence (demande du fondateur). Formes à gauche, outils en haut, fiche à droite, manette et Sauter sous les pouces ; tenu en hauteur, invitation à tourner (plein écran et blocage en paysage là où le navigateur le permet). 38 vérifications dans le navigateur, dont 11 sur iPhone simulé (hauteur et paysage).
- 2026-12-20 — Étape 4 terminée (sur le Marcheur) : forces P, N, f en flèches tracées comme les arêtes, étiquetées en newtons (m = 60 kg) ; trace du chemin, trajectoire prévue en pointillés pendant les sauts ; mesures et énergies dans le bandeau ; courbes v(t), h(t) ; maître du temps (pause, ralenti ×¼, retour en arrière sur 25 s environ). Chute libre rendue exacte (vitesse moyenne sur le pas : l'énergie mécanique se conserve) ; au sol la vitesse suit la pente (part verticale comprise). 63 tests unitaires, 45 vérifications dans le navigateur. Les forces sur les formes elles-mêmes viendront avec Rapier (étape 6).
- 2026-12-20 — Étape 4 revue à la demande du fondateur (« on ne comprend pas quelle action cause telle conséquence ») : plus de flèches figées ni de panneau plein de chiffres. Un narrateur (`src/visualisation/narrateur.ts`) repère l'action (immobile, démarre, marche, freine, pente, bloqué, glisse, saut, chute, atterrit) et ne montre que les forces et les chiffres qui la concernent ; les flèches naissent en grandissant, suivent leur valeur, puis s'estompent ; le bandeau apparaît et se tait en fondu. Au démarrage et au freinage, le frottement f = m a est montré (c'est lui qui pousse ou freine). 68 tests unitaires, 47 vérifications dans le navigateur.
- 2026-12-20 — Finitions demandées par le fondateur : les flèches partent du contour du bonhomme (v et f devant lui dans leur sens, P et N à côté du corps, P s'arrête juste au-dessus du sol) et suivent le corps à chaque image, sans traverser ni traîner derrière. Au doigt, la manette (moitié gauche, elle se place sous le pouce) et la rotation de la vue (autre doigt ; deux doigts pour zoomer) sont suivies doigt par doigt, totalement indépendantes. 68 tests unitaires, 48 vérifications dans le navigateur.
- 2026-12-20 — Étape 5 terminée : le Laboratoire des lois (`src/lois/`). Une loi = une carte (pesanteur, frottement, vent, attraction a = k/r², loi écrite aₓ aᵧ a_z) posée partout, dans une bulle (dôme de verre, la plus petite gagne) ou sur une forme ; équation affichée avec ses valeurs, réglages célèbres en un clic. Le Marcheur lit la pesanteur, le frottement et les poussées du lieu (même poussée des jambes : il saute 6 fois plus haut sur la Lune) ; billes qui rebondissent (e = 0,6) et roulent ; narrateur qui annonce le changement de loi ; univers parallèle : un double atténué du Marcheur et des billes avec une autre pesanteur. KaTeX non ajouté (équations en texte soigné, sans dépendance). Les objets lourds et empilés viendront avec Rapier (étape 6). 87 tests unitaires.
- 2026-12-20 — Étape 6 terminée : Bâtir (`src/batir/`). Pont Warren, tour, charpente en treillis spatial, formes de l'Atelier (déplacer, tourner, étirer) ; calcul par la méthode des déplacements (Cholesky, refait seulement quand la structure change) sous poids propre (lois du lieu), poids du Marcheur posé sur un plancher et charge réglable. Efforts sans couleur : pointes vers l'extérieur (traction) ou l'intérieur (compression), déformée exagérée, fissures, barre qui se courbe avant de flamber ; ruptures (traction, écrasement, flambement d'Euler) en cascade, mécanisme → effondrement. Matériaux balsa, bois, acier. Rapier n'a pas été nécessaire. 97 tests unitaires, 70 vérifications dans le navigateur.
- 2026-12-20 — Étape 7 terminée : `src/experiences/` (catalogue : données et règles pures, testées ; banc : pose la scène, tire les billes, fait lire le récit, vérifie les défis ; partage : la scène en lien `#s=…`, relue par `normaliserScene` et `normaliserLoi`). Cinq expériences (plume et marteau, plan incliné, canon de Newton, oscillateur, même pont balsa / acier) et deux défis (le trou avec une seule loi, le pont le plus léger, score gardé dans le navigateur). Le narrateur parle aussi hors du mode Marcheur pendant une expérience. Les billes sont désormais avancées par la méthode de Verlet (accélération reprise au point d'arrivée) : une orbite garde son altitude (±3 % sur un tour, au lieu de +17 %) ; la chute libre reste exacte. Pendule de Foucault écarté (la Terre ne tourne pas dans l'univers). Mise en ligne Vercel : le compte Vercel n'est relié à aucun compte GitHub, le lien du dépôt est refusé ; à faire par le fondateur (voir README, « Mise en ligne »). 113 tests unitaires, 88 vérifications dans le navigateur.
- 2026-12-20 — Mise en ligne : projet Vercel `axiome` relié au dépôt, première version (étape 7) sur https://axiome-amber.vercel.app, ouverte à tous, sans erreur au chargement.
- 2026-12-20 — Adresse https://axiome-univers.vercel.app liée à la branche de travail : chaque envoi la met à jour (le connecteur Vercel ne permet pas de changer la branche de production, restée `main`).
- 2026-12-20 — Étape 8 terminée : lois `magnetique` (q v × B, B vertical), `electrique` (k / r², d'une bulle ou d'une forme), `fluide` (Archimède + freinage, la plus petite bulle gagne), `onde` (une ou deux sources, superposition) ; elles agissent sur les billes seulement (`Regles.aBille`), le Marcheur les ignore. Tracés : quadrillage de l'onde, lignes de champ fléchées (traits des arêtes). Quatre expériences : deux lunes (Kepler), cyclotron, acier et mercure (Archimède), interférences (Young). Description en français (`src/experiences/description.ts`) : lecteur de phrases sans IA, testé ; ce qui n'est pas compris est rendu à l'utilisateur. Écarté : électromagnétisme complet (induction, courants), fluides qui coulent (Navier-Stokes), le Marcheur qui nage. 129 tests unitaires, 96 vérifications dans le navigateur.
- 2026-12-20 — Règle d'AXIOME posée par le fondateur : pour tout corps, toutes les forces qui s'appliquent sur lui se voient pendant qu'elles s'appliquent, comme pour le Marcheur. `src/visualisation/flechesCorps.ts` (flèches qui naissent, suivent et s'estompent ; rangées par paliers d'opacité pour rester fluides) ; `Recueil.milieu` donne chaque force à part ; les billes gardent leurs forces de contact (réaction, roulement, choc). Appliqué aux billes, à leurs doubles et au double du Marcheur (plus pâles), aux gravats (poids). Vérifié : la somme des flèches d'une bille est son accélération réelle. Les formes posées immobiles n'ont pas de flèches (rien ne bouge ; leurs efforts internes sont déjà dessinés sur les structures).
- 2026-12-20 — Demande du fondateur : le Marcheur montre toutes ses forces **en permanence** (`forcesPermanentes` dans `narrateur.ts` : P, N, f, F ; le narrateur précise ou ajoute v, R, le frottement du démarrage). La carte du narrateur gênait la vue : elle devient un sous-titre sans fond, qui se replie au titre après le temps de lire (≈ 45 ms par lettre, entre 2,5 et 9 s). 142 tests unitaires, 97 vérifications dans le navigateur.
- 2026-12-20 — Correction du fondateur : les forces du Marcheur ne restent pas figées (retour au narrateur, qui les montre puis les estompe) ; la règle se lit « au moment où elles agissent ». Billes : vitesse v et accélération a ajoutées ; au repos depuis 2,5 s, leurs flèches s'estompent ; le choc d'un rebond est nommé N (réaction normale) ; les flèches parallèles (une force et l'accélération qu'elle donne) se rangent côte à côte. Le sous-titre du narrateur est gardé.
