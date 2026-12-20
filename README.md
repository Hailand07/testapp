# AXIOME

Un univers noir et vectoriel où l'on construit des formes en 3D, où un petit personnage, le Marcheur, interagit avec elles, et où chaque loi de la physique devient **visible, modifiable et écrite en équation**.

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

- ✅ Étape 0 — fondations : outils, tests, intégration continue, rendu vectoriel transparent, loi des pentes.
- ✅ Étape 1 — Le Vide, refaite selon la référence du fondateur (style « Fil de fer » de la Flotte Hailand, ambiance façon *Sky : les enfants de la lumière*) : environnement gris foncé, sol uni sans grille, volumes voilés à arêtes grises fines, lumière qui suit l'heure (aube, après-midi, soir, nuit) avec ciel en dégradé, brume, ombres douces, étoiles et poussière lumineuse ; caméra libre souris + clavier.
- Prochaine : étape 2 — L'Atelier (créer et modifier ses propres formes).

## Commandes dans l'espace

| Action | Commande |
|---|---|
| Tourner | clic gauche + glisser |
| Glisser | clic droit + glisser |
| Avancer, reculer | molette |
| Se déplacer | Z Q S D (W A S D en QWERTY) ou flèches |
| Monter, descendre | E, A (Q en QWERTY) |
| Plus vite | Maj |
| Revenir au centre | F |

Le panneau **Ambiance** (en haut à droite) choisit l'aube, l'après-midi, le soir ou la nuit, règle l'heure à la minute près, ou laisse passer le temps (une journée en 6 minutes).
