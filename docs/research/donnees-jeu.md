# Recherche : source des données de jeu

*Rapport de phase 0 — 11 décembre 2026. Décision associée : [0002](../decisions/0002-donnees-jeu-dofusdude.md).*

## DofusDB : inutilisable pour ce projet

Depuis 2026, l'API DofusDB est soumise à la **licence LPNC-IA 1.0**, affichée à la racine de `https://api.dofusdb.fr/`. Extraits :

> 4.2 […] il est strictement interdit :
> - De générer un Projet majoritairement par IA : tout Projet dont la structure, le code, le contenu ou la logique a été produit en majorité (plus de 50 %) par des outils d'IA est exclu du champ de cette licence ;
> - D'intégrer l'API dans un pipeline automatisé piloté par l'IA sans intervention humaine significative ;
> - De rendre les données disponibles à tout système d'IA, agent autonome ou bot d'apprentissage automatique.

Farmdex est développé principalement avec Claude Code. Il est donc **exclu de la licence**, et l'assistant ne doit pas lire les données DofusDB. La licence impose aussi l'attribution et un partage dans les mêmes conditions. Le robots.txt de dofusdb.fr bloque aussi les robots IA.

*Note : quatre requêtes de test ont été faites sur l'API (un Bouftou, le Drakoalak, 50 monstres) avant la lecture de la licence. Les fichiers ont été supprimés et l'API n'est plus appelée.*

## dofusdude : la remplaçante

[dofusdude/dofus3-main](https://github.com/dofusdude/dofus3-main) publie **automatiquement les données brutes du client Dofus 3**, une release GitHub par version du jeu. Licence du dépôt : GPL-3.0. Pas de clause sur l'IA. Dernière release : **3.8.4.8**, le 10/12/2026.

Fichiers utiles (127 au total) :

| Fichier | Taille | Usage |
|---|---|---|
| `monsters.json` | 69 Mo | 5 205 monstres : grades (niveau, PV, XP, sagesse, résistances % et fixes), `drops`, `globalDrops`, `temporisDrops`, `subareas`, `race`, `correspondingMiniBossId`, `aggressiveLevelDiff`… |
| `subareas.json` | 0,8 Mo | 590 sous-zones : `monsters`, `level`, `areaId`, `dungeonId`, `associatedZaapMapId`, `basicAccountAllowed`, `harvestables`, `mapIds`, `neighbors`, `bounds`, `shape`, `entranceMapIds` |
| `areas.json`, `superareas.json` | petits | Hiérarchie des zones ; `superareas` donne `worldmapId` |
| `maps_information.json` | 4,9 Mo | 15 686 maps : `posX`, `posY`, `subAreaId`, `worldMap` |
| `dungeons.json` | 116 Ko | Donjons |
| `items.json`, `item_types.json`, `recipes.json` | 52 Mo, 72 Ko, 1,7 Mo | Objets, types, recettes |
| `monster_races.json`, `monsters_super_races.json` | petits | Races (pour exclure les Poutchs, etc.) |
| `random_drop_groups.json` | 137 Ko | Groupes de drop aléatoires (équipements depuis la 3.4 ?) — à étudier |
| `server_game_types.json` | 2 Ko | 0 Classique, 1 Héroïque, 2 Combat Kolizeum, 3 Tournoi, 4 Épique, 5 Temporis |
| `char_xp_mappings.json` | 0,5 Mo | Table d'XP des personnages |
| `fr.json` | 31 Mo | Textes français (`entries[nameId]`) |
| `worldmap_images.tar.gz` | 1,8 Go | Images de la carte du monde (phase 4) |
| `monster_images_*.tar.gz`, `items_images_*.tar.gz` | 10 à 170 Mo | Illustrations |

**Format** : exports bruts d'objets Unity (`references.RefIds[].data`, tableaux sous la forme `{"Array": [...]}`, textes par `nameId` dans `fr.json`). Il faut donc un parseur dans l'adaptateur. Les données sont les mêmes que celles de DofusDB, qui vient de la même extraction.

**Autres outils dofusdude** : `doduapi` (encyclopédie en ligne, api.dofusdu.de, GPL-3.0), `dodumap` (conversion en format plus lisible), SDK TypeScript. La documentation en ligne (docs.dofusdu.de) n'a pas pu être lue (page rendue en JavaScript).

## Constats de la phase 1 (11/12/2026)

- **Booléens des monstres** : dans les fichiers bruts, `isBoss`, `isMiniBoss`, `isQuestMonster`… sont compactés dans un champ `m_flags`. Décodage déduit statistiquement (H-DATA-01) : bit 2 = boss, bit 3 = archimonstre, bit 4 = monstre de quête.
- **`items.json`** contient aussi les effets des objets (`EffectInstanceDice`) : on ne garde que les classes `ItemData` et `WeaponData`.
- **Monstres rencontrables** : 1 748 sur 5 205, c'est-à-dire ceux placés dans une sous-zone, les boss de donjon et leurs archimonstres. Les autres sont des variantes de quête, de tutoriel ou d'événement.
- **Identifiants** : ceux de dofusdude sont ceux qu'attend Huzounet (2 232 des 3 054 objets suivis ont un prix sur Draconiros).
- **`random_drop_groups.json`** : contenu d'objets à ouvrir, pas des drops de monstres (H-DROP-08).
- **Classification** des 590 sous-zones : 279 zones ouvertes, 201 donjons, 52 dimensions, 30 techniques, 11 raids, 8 saisonnières, 6 expéditions, 3 Temporis. 35 groupes de sous-zones ont exactement les mêmes monstres (ex. Marécages d'Amakna et Marécages nauséabonds).

## À vérifier plus tard

- Le type de chacun des 13 serveurs (Classique, Héroïque, Épique…), qui conditionne `temporisDrops` et peut-être d'autres règles.
- Le sens des critères (`PO`, `PL`, `Qa`, `Sc`, `Mt`, `Ms`, `Pj`, `CU`, `DD`, `PB`, `Pm`, `Sv`, `HS`, `HA`…).
