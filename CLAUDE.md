# CLAUDE.md — AXIOME (Hailand07/testapp)

Projet sans lien avec l'écosystème Hailand : ne pas toucher à la base Supabase ni aux autres dépôts.

## Lire d'abord
- [`VISION.md`](./VISION.md) : la vision, les choix techniques, le plan par étapes et les décisions. C'est la référence (v2, 2026-12-21 : monde ouvert, système solaire, vie). L'ancienne vision et son journal sont dans [`docs/VISION-v1.md`](./docs/VISION-v1.md).
- Trois questions avant tout ajout : quelle loi le produit ? peut-on la modifier ? la voit-on à l'œil nu ? Une conséquence ne se règle jamais directement.
- Les points 💡 de VISION.md sont proposés, pas encore validés par le fondateur. Les décisions ci-dessous décrivent le code actuel (v1).

## Décisions prises
- Appareils : **ordinateur** (clavier + souris) d'abord, et **téléphone en paysage** depuis le 2026-12-20 (demande du fondateur : meilleur pour l'interactivité) : mise en page « paysage » (hauteur ≤ 500 px) ; tenu en hauteur, une invitation à tourner le téléphone (on peut rester en hauteur, mise en page de secours) ; commandes tactiles (`src/interface/tactile.ts`, classe `tactile` sur `body`). Toute nouvelle commande doit avoir son équivalent au doigt, et le test de bout en bout vérifie aussi un iPhone.
- Style (choisi le 2026-12-20) : celui du design « Fil de fer » de la Flotte Hailand (`packages/ui/src/designs3d.ts` du dépôt HailandX_Scorpion, lu seulement) : fond gris foncé, volumes voilés, arêtes grises fines, pas de grille ni de lueur néon. Lumière douce et atmosphérique façon *Sky : les enfants de la lumière*, qui suit l'heure. Priorité à la fluidité.
- Tout ce qui est dessiné dans la 3D (poignées, sélection, Marcheur, futures flèches de forces) est tracé **exactement comme les arêtes des formes**, façon Alan Becker : même épaisseur, même opacité, même teinte (qui suit l'heure), **aucune surbrillance, aucun trait épaissi, aucune couleur** (refusé par le fondateur). Utiliser `materiauxTraits()` / `enregistrerTraits()` de `src/rendu/vectoriel.ts`.
- Pile : TypeScript, Vite, Three.js, math.js (équations des surfaces, depuis l'étape 2) ; le Marcheur a un contrôleur maison par rayons (`src/marcheur/`), Rapier est gardé pour les objets (étapes 4 et 6).
- Modèle : la scène est un JSON (`src/monde/formes.ts`) ; les objets 3D en sont le reflet (`src/atelier/atelier.ts`). Toute donnée importée passe par `normaliserScene`.
- Lois (étape 5) : `src/lois/lois.ts` (le recueil dit, en tout point, g, μ et l'accélération ajoutée) ; tout corps (Marcheur, billes, double de l'univers parallèle) passe par `Controleur.regles` / `Laboratoire.regles()` ; ne jamais lire `G` en dur dans un nouveau calcul. Le double de l'univers parallèle et les bulles sont tracés atténués (même trait, opacité réduite), jamais en couleur.
- Bâtir (étape 6) : `src/batir/treillis.ts` (statique pure, testée), `src/batir/chantier.ts` (calcul à chaque image, ruptures, tracé). Les efforts ne sont **jamais** en couleur : pointes aux bouts des barres (extérieur = traction, intérieur = compression), fissures, courbure de flambement.
- Expériences et défis (étape 7) : `src/experiences/catalogue.ts` (données et vérifications pures, chaque expérience testée contre sa loi connue), `banc.ts` (déroulé), `partage.ts` (lien `#s=…`). Une scène reçue (lien, code) passe **toujours** par `normaliserScene` / `normaliserLoi`.
- Au-delà (étape 8) : champs, fluide et onde passent par `Milieu.aBille` / `Regles.aBille` (billes seulement, le Marcheur est neutre) ; l'onde est tracée, jamais en couleur. `src/experiences/description.ts` lit le français par règles (pas d'IA, rien d'exécuté) et rend ce qu'il n'a pas compris.
- **Règle d'AXIOME (fondateur, 2026-12-20) : pour tout corps, on voit toutes les forces qui s'appliquent sur lui, au moment où elles s'appliquent, comme pour le Marcheur** : une flèche par force, qui naît en grandissant, suit sa valeur et porte son nom ; avec la vitesse v et l'accélération a = ΣF / m. Comme pour le Marcheur, rien ne reste figé : au repos depuis 2,5 s, les flèches s'estompent (refusé par le fondateur : P et N affichés en permanence sur le Marcheur). Le choc d'un rebond s'appelle N (c'est la réaction normale, forte et brève). Billes, doubles de l'univers parallèle (plus pâles), gravats qui tombent. Outil commun : `src/visualisation/flechesCorps.ts` ; les lois donnent chaque force à part (`Recueil.milieu(…, parts)`). Tout nouveau corps ou toute nouvelle loi doit fournir ses forces à cet outil (test : `tests/forces-corps.test.ts`, la somme des flèches = l'accélération réelle). Flèches parallèles rangées côte à côte, étiquettes décalées.
- Le narrateur parle en **sous-titre** (pas de carte : elle gênait la vue, refusée par le fondateur) et se replie au titre après le temps de lire.
- Les formules saisies par l'utilisateur ne sont **jamais** exécutées comme du code (`eval`, `Function` interdits) : elles passent par l'analyseur de `src/monde/equation.ts` (mathjs, fonctions dangereuses désactivées, variables et fonctions vérifiées).

## Conventions
- Langue : **français** (interface, code, commentaires, commits).
- Commits au format conventionnel (`feat:`, `fix:`, `docs:`, `test:`, `refactor:`).
- Chaque loi physique a son test (`tests/`) qui la compare à un résultat connu.
- Avant de pousser : `npm run lint`, `npm test`, `npm run test:e2e`.
- À chaque étape terminée : mettre à jour l'état dans `README.md` et le journal de `VISION.md`.
- Une dépendance installée avec npm passe par `.npmrc` (`legacy-peer-deps=true`, contourne une erreur de npm sur les dépendances facultatives de Vitest).
