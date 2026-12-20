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

Étape 0 — fondations : outils, tests, intégration continue, scène témoin (pyramide et cube en rendu vectoriel transparent, loi des pentes affichée).
