# Farmdex

Où farmer dans Dofus 3, et combien ça rapporte vraiment : kamas par heure selon ton perso ou ta team, valeur des monstres, des zones et des donjons. Chaque chiffre est expliqué (sources, formule, hypothèses, date des prix).

**État : phase 1 (données) terminée.** Voir [docs/SPEC.md](docs/SPEC.md) et [le plan](docs/plan/phases-0-1.md).

## Développement

Node 24 est déclaré dans le projet ; pnpm le télécharge automatiquement.

```sh
npx pnpm install
npx pnpm test
npx pnpm dev
```

## Sources et crédits

- Données de jeu : [dofusdude/dofus3-main](https://github.com/dofusdude/dofus3-main) (GPL-3.0).
- Prix : [Huzounet](https://huzounet.fr/market) (relevés communautaires) et les relevés saisis à la main. Voir la [décision 0003](docs/decisions/0003-sources-prix-autorisations.md).
- Les données collectées sont publiées chaque jour dans la release [`data`](https://github.com/MatheoCarval/farmdex/releases/tag/data).

Farmdex est un site de fan gratuit et non commercial, **non affilié à Ankama**. Dofus est une marque d'Ankama ; les noms, illustrations et données de jeu restent la propriété d'Ankama.
