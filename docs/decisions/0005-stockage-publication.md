# 0005 — Stockage et publication des données

*Statut : acceptée — 11/12/2026.*

## Décision

| Donnée | Où | Format |
|---|---|---|
| Fichiers bruts dofusdude | `pipeline/.cache/dofusdude/<version>/` (cache local et cache Actions) | JSON Unity, ~170 Mo par version |
| Données de jeu normalisées | `pipeline/data/game/<version>.json.gz` + `current.json` | `GameData` validé par Zod, ~0,7 Mo |
| Historique des prix | `pipeline/data/farmdex.db` | SQLite via **`node:sqlite`** (intégré à Node 24) |
| Paquets du site | `pipeline/out/` | gzip + `manifest.json` (tailles, SHA-256) |
| Publication | Release GitHub **`data`** (pré-release) | `farmdex.db`, `manifest.json`, `bundles.tar.gz` |

## Pourquoi

- **Pas de Drizzle** : il n'a pas de pilote pour `node:sqlite`, et ses autres pilotes demandent un module natif (better-sqlite3) que pnpm 12 bloque par défaut. Avec trois tables (`price_observations`, `source_health`, `meta`), du SQL écrit à la main reste simple et testé.
- **Données de jeu hors SQLite** : elles changent une fois par version du jeu et sont lues en bloc. Un fichier JSON versionné suffit et sert directement à l'export.
- **Release plutôt que branche `data`** : pas de fichiers binaires qui gonflent l'historique Git. L'action quotidienne récupère `farmdex.db`, ajoute les nouveaux relevés, puis republie.
- Les assets de release ne sont pas servis avec CORS : en phase 3, le déploiement GitHub Pages téléchargera `bundles.tar.gz` et le servira avec le site (même origine).

## Mesures (Draconiros, 11/12/2026)

Export complet : 9 fichiers, **0,70 Mo compressés** (données de jeu 0,65 Mo, prix Draconiros 41 Ko). Normalisation d'une version du jeu : environ 5 s. Collecte d'un serveur : environ 1 min.
