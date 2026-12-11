# Plan détaillé — phases 0 et 1

*Mis à jour le 11/12/2026.*

## Phase 0 — Cadrage : terminée

| # | Tâche | État |
|---|---|---|
| 0.1 | Questions de départ posées et réponses consignées ([0004](../decisions/0004-cadrage.md)) | fait |
| 0.2 | Rapport formule de drop ([formule-drop.md](../research/formule-drop.md)) | fait |
| 0.3 | Rapport formule d'XP ([formule-xp.md](../research/formule-xp.md)) | fait |
| 0.4 | Rapport sources de prix ([sources-prix.md](../research/sources-prix.md)) | fait |
| 0.5 | Rapport données de jeu ([donnees-jeu.md](../research/donnees-jeu.md)) ; DofusDB remplacé par dofusdude ([0002](../decisions/0002-donnees-jeu-dofusdude.md)) | fait |
| 0.6 | Rapport carte ([carte.md](../research/carte.md)) | fait |
| 0.7 | Données manquantes ([donnees-manquantes.md](../research/donnees-manquantes.md)) et [hypothèses](../hypotheses.md) | fait |
| 0.8 | `CLAUDE.md`, `docs/SPEC.md`, décisions | fait |
| 0.9 | Squelette du monorepo, CI GitHub Actions | fait |
| 0.10 | Messages aux sources | facultatifs (projet perso) |
| 0.11 | Licence du code | **à décider par toi** (proposition : GPL-3.0) |

## Phase 1 — Données : terminée

| # | Tâche | État | Où |
|---|---|---|---|
| 1.1 | Schémas Zod des données de jeu et des paquets | fait | `packages/schema/src/game.ts`, `bundles.ts` |
| 1.2 | Adaptateur dofusdude : dernière version par redirection, téléchargement en cache, parseur Unity, normalisation, textes FR | fait | `pipeline/src/sources/dofusdude/` |
| 1.3 | Fixtures réelles (6 monstres, 13 sous-zones, 4 donjons) et tests ; arrêt net si le format change | fait | `__fixtures__/3.8.4.8/`, `normalize.test.ts` |
| 1.4 | Table des critères de drop | partiel : codes sûrs (`ST`) ou déduits (`PL`, `PO`, `Q*`, `Pj`), les autres « inconnus » | `pipeline/src/game/criteria.ts` |
| 1.5 | Étude de `random_drop_groups.json` | fait : contenu d'objets à ouvrir, pas des drops (H-DROP-08) | [donnees-jeu.md](../research/donnees-jeu.md) |
| 1.6 | Type de chacun des 13 serveurs | **reporté** : absent des données, H-SRV-01 inchangée | — |
| 1.7 | SQLite | fait, `node:sqlite` sans Drizzle ([0005](../decisions/0005-stockage-publication.md)) | `pipeline/src/db/store.ts` |
| 1.8 | Classification des lieux et regroupement des listes de monstres identiques | fait | `pipeline/src/game/classify.ts` |
| 1.9 | `price_observations`, normalisation, rejet du bruit ≤ 1 kama | fait | `store.ts`, `huzounet/index.ts` |
| 1.10 | Adaptateur Huzounet (50 objets par requête, 1 requête/s, nouvelles tentatives) | fait, **activé** | `pipeline/src/sources/huzounet/` |
| 1.11 | Import des prix saisis à la main | fait | `pipeline/src/sources/manual/`, `cli import-manual` |
| 1.12 | `source_health` : couverture, alerte si baisse de plus de 20 points ou changement de format | fait | `pipeline/src/collect.ts` |
| 1.13 | Export : paquets par version et par tranche de niveau, gzip, manifeste SHA-256, validation Zod | fait | `pipeline/src/export/bundles.ts` |
| 1.14 | Action quotidienne : version dofusdude, prix des 13 serveurs, export, publication dans la release `data` | fait | `.github/workflows/data.yml` |
| 1.15 | Taille | fait : 0,70 Mo pour les données de jeu et les prix de Draconiros | résumé de l'action |
| 1.16 | Images des monstres (128 px) et des objets (64 px) en WebP, depuis les archives dofusdude | fait : 1 137 + 6 794 images, 15,8 Mo, aucune manquante | `pipeline/src/images.ts` |

**Résultats sur la version 3.8.4.8** :
- 1 748 monstres rencontrables, 12 218 lignes de drop, 590 sous-zones, 207 donjons, 7 951 objets, 4 768 recettes, 15 685 maps.
- Draconiros : 2 232 des 3 054 objets suivis ont un prix, 5 238 relevés du 24/09 au 11/12/2026.

**Reste ouvert** : types de serveurs (H-SRV-01), sens complet des critères, `globalDrops` et `temporisDrops` pas encore exportés (exclus par défaut de toute façon, H-DROP-10).

## Suite : phase 2 — Moteur v1

Prix robustes (médiane pondérée, MAD, p25/p75, confiance), modèles de drop `linear-legacy` puis `dofus3-v1`, valeur d'un monstre et d'une zone, traces. Pour la fin de phase, il faut tes relevés de calibrage en jeu ([protocole](../research/formule-drop.md#5-protocole-de-calibrage-à-faire-en-jeu)).
