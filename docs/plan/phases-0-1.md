# Plan détaillé — phases 0 et 1

*Mis à jour le 11/12/2026.*

## Phase 0 — Cadrage

| # | Tâche | État |
|---|---|---|
| 0.1 | Questions de départ posées et réponses consignées ([0004](../decisions/0004-cadrage.md)) | fait |
| 0.2 | Rapport formule de drop ([formule-drop.md](../research/formule-drop.md)) | fait |
| 0.3 | Rapport formule d'XP ([formule-xp.md](../research/formule-xp.md)) | fait |
| 0.4 | Rapport sources de prix ([sources-prix.md](../research/sources-prix.md)) | fait, 3 sites à évaluer par toi |
| 0.5 | Rapport données de jeu ([donnees-jeu.md](../research/donnees-jeu.md)) ; DofusDB remplacé par dofusdude | fait, décision [0002](../decisions/0002-donnees-jeu-dofusdude.md) à valider |
| 0.6 | Rapport carte ([carte.md](../research/carte.md)) | fait |
| 0.7 | Rapport données manquantes ([donnees-manquantes.md](../research/donnees-manquantes.md)) et [hypothèses](../hypotheses.md) | fait |
| 0.8 | `CLAUDE.md`, `docs/SPEC.md`, décisions 0001 à 0004 | fait |
| 0.9 | Squelette du monorepo (web, engine, schema, pipeline), CI GitHub Actions | fait |
| 0.10 | Messages aux sources ([messages.md](../contacts/messages.md)) | rédigés, **à envoyer par toi** |
| 0.11 | Choix de la licence du code | **à décider par toi** |

**Fini quand** : rapports écrits ✔, chaque inconnue a un paramètre et un défaut ✔, `pnpm test` passe ✔ (en local et en CI).

## Phase 1 — Données

Objectif : un export complet et validé des données de jeu, versionné, et l'infrastructure des prix prête à recevoir les sources autorisées.

### 1A. Données de jeu (dofusdude)

| # | Tâche | Détail |
|---|---|---|
| 1.1 | Schémas Zod des données de jeu | `Monster`, `MonsterGrade` (résistances), `MonsterDrop`, `SubArea`, `Area`, `SuperArea`, `MapPosition`, `Dungeon`, `Item`, `ItemType`, `Recipe`, `GameVersion` |
| 1.2 | Adaptateur `dofusdude` | Téléchargement d'une release (tag = version du jeu), cache disque, sommes de contrôle, parseur Unity → schémas, textes via `fr.json` |
| 1.3 | Fixtures et tests de l'adaptateur | Extraits réduits de chaque fichier (quelques monstres, sous-zones) ; test d'alerte si le format change |
| 1.4 | Table de traduction des critères de drop | `PO`, `PL`, `Qa`, `Qo`, `Qf`, `Qs`, `Sc`, `Mt`, `Ms`, `Pj`, `CU`, `DD`, `PB`, `Pm`, `Sv`, `HS`, `HA`… → libellé FR et catégorie (quête, niveau, objet, métier, événement) |
| 1.5 | Étude de `random_drop_groups.json` | Comprendre les équipements aléatoires de la 3.4. Met à jour H-DROP-08 |
| 1.6 | Correspondance des 13 serveurs et de leur type | Met à jour H-SRV-01 |
| 1.7 | Base SQLite (Drizzle) | Tables de la SPEC §9. Chargement d'une version du jeu, idempotent |
| 1.8 | Classification des lieux | Zone ouverte, donjon, expédition, saisonnière, dimension ; regroupement des sous-zones aux listes de monstres identiques |

### 1B. Prix

| # | Tâche | Détail |
|---|---|---|
| 1.9 | Interface `PriceSource` et table `price_observations` | Normalisation en prix unitaire, taille de lot gardée, bruit ≤ 1 kama rejeté |
| 1.10 | Adaptateur Huzounet | Lots de 50 objets, 1 requête/s, `enabled: false` ; tests sur fixtures |
| 1.11 | Format d'import des prix saisis à la main | JSON exporté par le site, rechargeable dans le pipeline |
| 1.12 | `source_health` | Couverture, fraîcheur, alerte en cas de chute de couverture ou de changement de format |

### 1C. Export et automatisation

| # | Tâche | Détail |
|---|---|---|
| 1.13 | Export des paquets | Par serveur et par version du jeu, découpés par plage de niveau, gzip, manifeste (dates, sommes de contrôle), validation Zod |
| 1.14 | Action GitHub planifiée | Vérifie chaque jour s'il y a une nouvelle version dofusdude ; collecte des prix des sources activées toutes les 6 h ; publie les paquets (Releases ou branche `data`) |
| 1.15 | Taille et performance | Objectif : un serveur en quelques Mo compressés. Mesure dans la CI |

**Fini quand** : un export complet et validé des données de jeu est produit automatiquement. Les prix contiennent les sources autorisées, avec leur historique. Si Huzounet n'a pas répondu, la phase 1 se termine avec les données de jeu et les prix saisis à la main, et l'adaptateur Huzounet attend son activation.
