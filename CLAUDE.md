# Farmdex — notes for Claude

Dofus 3 farming-profitability fan site (where/what to farm, kamas per hour, with explainable numbers). Full spec: [docs/SPEC.md](docs/SPEC.md). Decisions: [docs/decisions/](docs/decisions/). Unknown game values: [docs/hypotheses.md](docs/hypotheses.md).

## Hard rules

- **Never add Claude as a contributor**: no `Co-Authored-By` trailer in commits, no "Generated with Claude Code" line in PRs or anywhere else. The owner asked for this explicitly.
- **Never call the DofusDB API** (`api.dofusdb.fr`) and never read DofusDB data: its license (LPNC-IA 1.0) forbids AI-built projects and making data available to AI agents. Game data comes from dofusdude releases (decision 0002).
- **Never read or scrape sites that forbid or block automated/AI access** (robots.txt, CGU or 403): MizanBot, Astrub.net, Kamaradar, DofusTeam, dofus.com, ankama.com. Ask the user to check them.
- Personal project: price sources need no permission (decision 0003). Huzounet is collected daily; stay at ≤ 1 req/s per source.
- Nothing that reads or automates the Dofus client (no sniffing, memory reading, bots, macros).
- **Never invent a game value or formula.** Unknown → parameter with a default, an `H-…` id in `docs/hypotheses.md`, and a "hypothèse" badge in the UI.
- Every engine function returns `Explained<T>` (`value` + `trace`). No bare numbers reach the UI.

## Language

- UI text and docs: **French only** (no i18n library; strings live in the components).
- Code, identifiers, commit messages, CLAUDE.md: English.

## Layout

```
apps/web          Vite 8 + React 19 site
packages/schema   Zod 4 schemas + shared types (servers, prices, traces, game data)
packages/engine   pure TS calculation engine (no UI deps), Vitest
pipeline          ETL: sources/{dofusdude,huzounet,manual}, SQLite (node:sqlite), exports, cli.ts
docs/             SPEC, decisions, research, hypotheses, plan, contacts
```

## Commands

Node 24 is declared in the project (`.node-version`, `devEngines`). The machine's global Node is older; pnpm downloads the right runtime for the project.

```sh
npx pnpm install        # or `pnpm install` if pnpm is installed globally
npx pnpm test           # vitest across all workspaces
npx pnpm typecheck      # tsc --noEmit in each workspace
npx pnpm lint           # eslint
npx pnpm format         # prettier --write
npx pnpm build          # build the web app

# pipeline (Node runs the .ts files directly, no build step)
npx pnpm --filter @farmdex/pipeline run cli game      # download + normalize latest dofusdude version
npx pnpm --filter @farmdex/pipeline run cli prices --servers 295   # collect prices (all 13 by default)
npx pnpm --filter @farmdex/pipeline run cli export    # bundles, WebP images, manifest in pipeline/out/ (--no-images to skip)
npx pnpm --filter @farmdex/pipeline run collect       # game + prices + export
```

Pipeline state lives in `pipeline/data/` (normalized game data, `farmdex.db`) and is gitignored. In CI, the `Données` workflow runs daily and publishes `farmdex.db`, `manifest.json` and `bundles.tar.gz` to the `data` release (decision 0005).

## Conventions

- ESM everywhere, `"type": "module"`. Strict TypeScript (`tsconfig.base.json`).
- Workspace packages are consumed as TS source (`exports` → `src/index.ts`), with no build step between packages. Imports use explicit `.ts` extensions and only erasable TS syntax (no enums, no parameter properties) so Node can strip types.
- Raw upstream formats are parsed with Zod schemas (`sources/*/raw.ts` or inline): a parse failure means the source changed format and must fail loudly.
- Test fixtures are small real extracts under `src/**/__fixtures__/` (dofusdude 3.8.4.8, one Huzounet response).
- Tests sit next to the code: `src/**/*.test.ts`.
- Network etiquette for adapters: at most 1 req/s per source, 6 h cache minimum, User-Agent `Farmdex/<version> (+https://github.com/MatheoCarval/farmdex)`.
- Keep `docs/` current: one note per significant decision in `docs/decisions/NNNN-*.md`, research in `docs/research/`, hypotheses updated when calibration confirms or refutes them.
- Each phase ends with green tests and a short recap of what was done and what remains (see `docs/plan/`).
