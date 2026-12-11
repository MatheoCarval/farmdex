# 0002 — Données de jeu : dofusdude au lieu de DofusDB

*Statut : acceptée — 11/12/2026.*

> Tu as proposé de garder DofusDB malgré tout, puisque le projet est perso. Je ne l'ai pas fait : sa licence interdit spécifiquement de rendre ses données disponibles à un agent IA, ce que je suis. dofusdude fournit exactement les mêmes données, donc cela ne coûte rien au projet.

## Contexte

Ton document prévoyait DofusDB comme source principale des données de jeu. Sa licence d'API (LPNC-IA 1.0, 2026) exclut les projets « produit[s] en majorité (plus de 50 %) par des outils d'IA » et interdit de « rendre les données disponibles à tout système d'IA, agent autonome ». Farmdex est développé principalement par Claude Code : ces deux clauses s'appliquent. Détails dans [docs/research/donnees-jeu.md](../research/donnees-jeu.md).

## Décision

- Source des données de jeu : les **releases GitHub de [dofusdude/dofus3-main](https://github.com/dofusdude/dofus3-main)**, l'export brut du client Dofus 3 mis à jour à chaque version (GPL-3.0, pas de clause IA).
- Adaptateur `pipeline/sources/dofusdude/` : télécharge les fichiers d'une version donnée, les parse et les normalise vers nos schémas Zod. Tout est **versionné par version du jeu** (tag de la release, ex. `3.8.4.8`).
- **DofusDB n'est plus appelé**, ni par le pipeline, ni par l'assistant.
- Attribution visible sur le site : « Données de jeu extraites par dofusdude (GPL-3.0). Dofus est une marque d'Ankama. Site non affilié à Ankama. »

## Alternatives écartées

- **Demander une exception à DofusDB** : la licence vise justement les projets faits par IA, et l'assistant ne pourrait toujours pas lire les données. Tu peux demander quand même, mais ce n'est pas nécessaire.
- **Extraire nous-mêmes les fichiers du client** : même résultat que dofusdude, avec plus de travail et une zone grise vis-à-vis des CGU d'Ankama.

## Conséquences

- Il faut écrire un parseur du format Unity (`references.RefIds[].data`, `{"Array": [...]}`, textes via `fr.json`). C'est un peu plus de travail qu'avec l'API, mais tout tient dans un seul téléchargement par version : pas de pagination, pas de limite de débit.
- La licence du code de Farmdex est à choisir (voir le récapitulatif de phase 0). La GPL-3.0 est la plus simple au vu des données utilisées.
