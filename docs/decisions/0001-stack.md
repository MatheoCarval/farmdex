# 0001 — Stack technique

*Statut : acceptée — 11/12/2026.*

## Contexte

Une application de données : quelques Mo de données par serveur, des calculs côté client recalculés en moins de 200 ms, un site statique hébergé gratuitement, une collecte planifiée. Pas de comptes, pas de serveur applicatif.

## Décision

| Domaine | Choix | Pourquoi |
|---|---|---|
| Dépôt | Monorepo **pnpm** (workspaces), TypeScript partout | Types et schémas partagés entre la collecte, le moteur et le site |
| Runtime | **Node 24 LTS** (`.node-version`, `engines`) | Ton document prévoyait Node 22, en fin de vie en avril 2027. Vite 8 demande ≥ 20.19 et Vitest 5 ≥ 22.12 |
| Langage | **TypeScript 6.0** | TypeScript 7 (compilateur natif) est sorti, mais typescript-eslint ne le supporte pas encore (`typescript < 6.1`). On passera à la 7 quand ce sera le cas |
| Site | **Vite 8 + React 19** | Site statique, rapide à construire. Next.js n'apporte rien sans rendu serveur |
| Routage et état | TanStack Router (filtres dans l'URL), TanStack Query, TanStack Table (virtualisé), Zustand avec persistance (profils locaux) | Comme proposé |
| UI | Tailwind CSS + shadcn/ui | Comme proposé (installés en phase 3) |
| Graphiques | **Apache ECharts** | Milliers de points en canvas, zoom, boîtes à moustaches, cascade, nuages et bandes p25–p75 natifs. visx demanderait de tout construire. Palette lisible par les daltoniens configurable |
| Carte | **Leaflet en `CRS.Simple`** | 15 000 cases en canvas, c'est fluide. MapLibre ou deck.gl seulement si les tuiles d'images posent problème |
| Calculs | Web Worker + Comlink | Le moteur tourne hors du fil principal |
| Moteur | `packages/engine`, TS pur, **Vitest** | Testable, sans dépendance à l'interface |
| Schémas | `packages/schema`, **Zod 4** | Validation à l'export et au chargement |
| Collecte | `pipeline`, Node 24, SQLite via **Drizzle**, `node:sqlite` ou better-sqlite3 (à trancher en phase 1) | Historique des prix local, exports JSON compressés |
| Qualité | ESLint 10 + typescript-eslint, Prettier, Vitest, Playwright (phase 3) | |
| CI | GitHub Actions : typecheck, lint, tests, build | Dépôt public : minutes gratuites illimitées |
| Hébergement | **GitHub Pages** (dépôt public, gratuit) | Plus simple avec Actions. Cloudflare Pages ou R2 si la taille des tuiles l'impose |
| Données publiées | Releases GitHub ou branche `data` (à trancher en phase 1) | Gratuit. Rien de publié tant que les sources de prix n'ont pas donné leur accord (décision 0003) |
| Langue | Français uniquement, **pas d'i18n** | Ta réponse à la question 8 |

## Conséquences

- La CI fixe Node 24. En local, pnpm utilise la version déclarée dans le projet : aucune installation globale n'est nécessaire.
- Les versions exactes sont figées dans `pnpm-lock.yaml`.
