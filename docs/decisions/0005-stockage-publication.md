# 0005 — Stockage et publication des données

*Statut : acceptée — 11/12/2026.*

## Décision

| Donnée | Où | Format |
|---|---|---|
| Fichiers bruts dofusdude | `pipeline/.cache/dofusdude/<version>/` (cache local et cache Actions) | JSON Unity, ~170 Mo par version, plus les archives d'images (~100 Mo) |
| Données de jeu normalisées | `pipeline/data/game/<version>.json.gz` + `current.json` | `GameData` validé par Zod, ~0,7 Mo |
| Historique des prix | `pipeline/data/farmdex.db` | SQLite via **`node:sqlite`** (intégré à Node 24) |
| Paquets du site | `pipeline/out/` | gzip + `manifest.json` (tailles, SHA-256) |
| Images | `pipeline/out/img/monsters/<gfxId>.webp` (128 px), `pipeline/out/img/items/<iconId>.webp` (64 px) | WebP qualité 80, transparence conservée |
| Publication | Release GitHub **`data`** (pré-release) | `farmdex.db`, `manifest.json`, `bundles.tar.gz` |

## Pourquoi

- **Pas de Drizzle** : il n'a pas de pilote pour `node:sqlite`, et ses autres pilotes demandent un module natif (better-sqlite3) que pnpm 12 bloque par défaut. Avec trois tables (`price_observations`, `source_health`, `meta`), du SQL écrit à la main reste simple et testé.
- **Données de jeu hors SQLite** : elles changent une fois par version du jeu et sont lues en bloc. Un fichier JSON versionné suffit et sert directement à l'export.
- **Release plutôt que branche `data`** : pas de fichiers binaires qui gonflent l'historique Git. L'action quotidienne récupère `farmdex.db`, ajoute les nouveaux relevés, puis republie.
- **Images** : dofusdude publie avec chaque version les images extraites du client (`monster_images_128.tar.gz`, `items_images_64.tar.gz`). On ne garde que celles des monstres et objets exportés, converties en WebP (environ 3 fois plus légères que le PNG). Plusieurs monstres partagent un même visuel (`gfxId`), plusieurs objets une même icône (`iconId`). Le manifeste donne le nombre d'images, leur poids et les identifiants manquants. Les images restent la propriété d'Ankama, le site le mentionne.
- Les assets de release ne sont pas servis avec CORS : en phase 3, le déploiement GitHub Pages téléchargera `bundles.tar.gz` et le servira avec le site (même origine).

## Mesures (Draconiros, 11/12/2026)

Export complet : 9 fichiers, **0,70 Mo compressés** (données de jeu 0,65 Mo, prix Draconiros 41 Ko). Normalisation d'une version du jeu : environ 5 s. Collecte d'un serveur : environ 1 min.

Images (version 3.8.4.8) : **1 137 visuels de monstres (4,8 Mo)** pour les 1 748 monstres, **6 794 icônes d'objets (11,0 Mo)** pour les 7 951 objets, aucune manquante. Première conversion : environ 1 min, puis quelques secondes (les images déjà converties sont gardées). Le site ne charge que les images affichées.
