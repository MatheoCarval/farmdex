# Farmdex — Spécification

*Version 1.0 — 11/12/2026. Reprend le document de départ, mis à jour avec les décisions de la phase 0 ([docs/decisions/](decisions/)) et les résultats de recherche ([docs/research/](research/)). Les changements par rapport au document de départ sont marqués **[modifié]**.*

## 1. Objectif

Un site de fan, gratuit et non commercial, qui répond à quatre questions pour un joueur de Dofus 3 :

1. Avec mon perso ou ma team (niveaux, PP, temps de jeu), **où est-ce que je gagne le plus de kamas par heure**, et avec quelle fiabilité ?
2. Quel monstre farmer pour obtenir **une ressource donnée** au meilleur rythme ?
3. Comment évolue **l'économie de mon serveur** ?
4. Que vaut **un run de donjon**, clé comprise ?

Principes :
- **Chaque chiffre s'explique** : sources, formule, entrées, date des prix, confiance. Panneau « Pourquoi ? ».
- **Rien d'inventé** : toute valeur inconnue est un paramètre marqué « hypothèse » ([hypotheses.md](hypotheses.md)).
- Incertitude affichée (intervalles), données fraîches, filtres instantanés.
- **Tout est une option** : profil, priorités (kamas, XP, ressources), préférence de risque. Aucun profil imposé. **[modifié]**

## 2. Périmètre

- **Les 13 serveurs** dès le départ : Draconiros (295, par défaut), Brial (351), Dakal (353), Hell Mina (294), Imagiro (291), Kourial (355), Mikhal (354), Ombre (50), Orukam (292), Rafal (350), Salar (352), Tal Kasha (290), Tylezia (293). Ce sont les ids Huzounet. **[modifié]**
- Interface **en français uniquement**, sans i18n. Le code, les identifiants et les commits sont en anglais. **[modifié]**
- Dépôt public, site statique gratuit (GitHub Pages). **[modifié]**

## 3. Sources de données

### 3.1 Architecture

Chaque source est un module de `pipeline/src/sources/<nom>/` qui implémente une interface commune :

```ts
interface PriceSource {
  id: string;
  enabled: boolean;               // false tant que l'autorisation n'est pas obtenue
  fetchPrices(server: ServerId, itemIds: number[]): Promise<PriceObservation[]>;
  healthCheck(): Promise<SourceHealth>;
}

interface GameDataSource {
  id: string;
  latestVersion(): Promise<GameVersion>;
  load(version: GameVersion): Promise<GameData>;   // versionné par version du jeu
}
```

`PriceObservation` : `source`, `server`, `itemId`, `unitPrice`, `lotSize` (1, 10, 100, 1000 ou null), `observedAt` (ISO), `raw?`.

### 3.2 Données de jeu **[modifié]**

- **Principale : [dofusdude/dofus3-main](https://github.com/dofusdude/dofus3-main)**, l'export brut du client Dofus 3, une release par version du jeu (GPL-3.0).
- **DofusDB n'est pas utilisé** : sa licence exclut les projets développés majoritairement par IA ([décision 0002](decisions/0002-donnees-jeu-dofusdude.md)).
- Vérifications ponctuelles : l'encyclopédie officielle (par toi, l'assistant ne peut pas la lire) et les relevés en jeu.

### 3.3 Prix **[modifié]**

Voir [sources-prix.md](research/sources-prix.md) et la [décision 0003](decisions/0003-sources-prix-autorisations.md).

| Source | État |
|---|---|
| Saisie perso | Phase 3. Source prioritaire quand elle est récente |
| Huzounet | **Collecté chaque jour** (13 serveurs) depuis la phase 1 |
| KamaMaster | Candidat pour les runes (brisage), pas d'API connue |
| DofusTeam | Non collecté : ses CGU interdisent l'extraction automatisée |
| MizanBot, Astrub.net, Kamaradar | Non collectés : ils bloquent l'accès automatisé |
| Metamob | Pas de prix ; archimonstres en phase 6 (API avec clé) |

### 3.4 Règles d'usage (obligatoires)

- Projet perso : pas d'autorisation demandée ([décision 0003](decisions/0003-sources-prix-autorisations.md)), mais pas de collecte sur les sites qui l'interdisent ou la bloquent.
- Au plus 1 requête par seconde et par source, cache, User-Agent `Farmdex/<version> (+https://github.com/MatheoCarval/farmdex)`.
- **Interdit** : tout ce qui lit ou automatise le client Dofus (sniffer, lecture mémoire, bot, macro). Relevés perso uniquement par saisie manuelle.
- Les sites qui refusent les agents IA ne sont jamais lus par l'assistant.
- Crédits visibles pour chaque source, mention « site non affilié à Ankama », illustrations « propriété d'Ankama ».

## 4. Stack

Voir la [décision 0001](decisions/0001-stack.md) : monorepo pnpm, Node 24, TypeScript 6, Vite 8 + React 19, TanStack (Router, Query, Table), Zustand, Tailwind + shadcn/ui, ECharts, Leaflet en `CRS.Simple`, Web Worker + Comlink, Zod 4, SQLite + Drizzle, Vitest, Playwright, GitHub Actions, GitHub Pages.

```
apps/web          site (React)
packages/schema   schémas Zod et types partagés
packages/engine   moteur de calcul pur (prix, drop, valeurs, temps, XP) + traces
pipeline          collecte, SQLite, exports
docs/             spec, décisions, recherche, hypothèses, plan
```

## 5. Modèle de calcul

Toute fonction du moteur renvoie `Explained<T> = { value: T; trace: TraceStep[] }`. Un `TraceStep` contient un libellé, une formule, les entrées, le résultat et des références : source, hypothèse (`H-…`), date des prix. L'interface en tire le panneau « Pourquoi ? ».

### 5.1 Prix d'un objet (par serveur)

1. **Normalisation** de toutes les observations en prix unitaire, en gardant la taille de lot. Rejet du bruit : ≤ 1 kama (H-PRICE-03) et valeurs absurdes.
2. **Estimateur robuste** : médiane pondérée dans le temps (demi-vie de 14 jours, H-PRICE-01) après filtrage MAD (H-PRICE-02). On garde aussi p25 et p75.
3. **Consensus multi-sources** pondéré par la fiabilité mesurée de chaque source (écart historique avec les autres, fraîcheur). Les désaccords forts sont signalés.
4. **Confiance** de 0 à 1 (nombre de relevés, âge, dispersion, accord entre sources), avec un libellé : fiable / indicatif / inconnu.
5. **Indicateurs** : tendance sur 7 et 30 jours, volatilité, liquidité estimée (H-PRICE-04), plancher de recyclage, valeur de brisage (si une source de runes est autorisée).
6. **Mode de prix** au choix : prudent (p25), médian, optimiste (p75), dernier relevé. Plus des surcharges manuelles par objet.
7. **Plafond de liquidité** en option (désactivé par défaut).

### 5.2 Chance de drop **[modifié]**

Voir [formule-drop.md](research/formule-drop.md). La formule actuelle n'est pas publique.

- Modèles versionnés : `linear-legacy` (contrôle) et `dofus3-v1` (paramétré : modulation de la PP selon l'écart de niveau, poids des bonus non maîtrisables, courbe de PP). `dofus3-v1` devient le modèle par défaut une fois calibré.
- Taux fixes : `disableDropModificator` (H-DROP-04) et équipements depuis la 3.4 (H-DROP-08).
- Drops limités (`count` < 63, H-DROP-03) : stratégies `independent-capped` (par défaut) ou `pp-desc`. Espérance exacte par convolution.
- Exclus par défaut, avec un interrupteur : `globalDrops`, drops avec critères, `temporisDrops`. Le coefficient Kolizeum (`ST=2`) est ignoré.
- **Calibrage** : saisie de relevés en jeu (monstre, objet, PP, niveau, % affiché). Le moteur ajuste les paramètres et affiche l'écart. Critère : 5 cas reproduits à ±1 point de %.

### 5.3 Valeur d'un monstre

Pour chaque personnage de la team : `Σ chance(perso, drop) × prix(drop)`, en tenant compte des limites `count`. Kamas lâchés en option (H-KAMAS-01, désactivés). Distribution des grades uniforme par défaut. Sorties : moyenne, écart-type, contribution de chaque objet, **indice de concentration** (profil jackpot ou régulier).

### 5.4 Valeur d'une zone

- Poids d'apparition : uniforme par défaut (H-ZONE-01), éditables, calibrables par le journal.
- Exclusion des apparitions rares (H-ZONE-03), désactivable, avec la liste visible des monstres exclus.
- Sous-zones aux listes de monstres identiques regroupées dans les classements.
- **Monte-Carlo** : taille des groupes (H-ZONE-02), tirage des monstres et des grades, étoiles, archimonstres en option (H-ZONE-04). Sorties : p10, p50 et p90 par combat et par heure. Résultat rapide d'abord, affiné ensuite.

### 5.5 Temps et kamas par heure

- PV effectifs selon l'élément : `(PV + bouclier) / (1 − résistance %)`, résistances fixes soustraites par coup (dégâts moyens par coup saisis dans le profil).
- Durée de combat = tours nécessaires × durée d'un tour de team (H-TIME-01). Temps hors combat par zone (H-TIME-02).
- `kamas/h = valeur d'un combat / (durée du combat + temps hors combat)`. Les vrais temps du journal de farm remplacent les estimations.

### 5.6 XP

Modèle `xp-param-v1` ([formule-xp.md](research/formule-xp.md)), calibré par l'aperçu d'XP en jeu. **Score combiné** : pondération kamas / XP / ressources ciblées, réglable.

### 5.7 Donjons

Valeur d'un run = monstres de toutes les salles + boss + challenges, moins le coût de la clé (le moins cher entre le prix HDV et le coût de craft via les recettes), divisée par la durée du run. Variante par personnage pour une team de N. Bonus de la recherche de groupe (+30 % en file aléatoire, 3.6) en option.

### 5.8 Accessibilité

Fenêtre de niveau selon le profil et la taille de la team, zones réservées aux abonnés (`basicAccountAllowed`), prérequis de quête cochés dans le profil, zaap le plus proche, monstres agressifs (`aggressiveLevelDiff`). Un lieu inaccessible est grisé ou masqué.

### 5.9 Tranches de niveau

1. **« Mon niveau »** (par défaut) : monstres de [niveau − 20 ; niveau + 10] en solo, bornes réglables, élargies selon la taille de la team.
2. **Tranches de 10** (1–10 … 191–199), puis 200 découpé selon les monstres de fin de jeu (200–205, 206–210, 211+), en séparant zones ouvertes, dimensions et expéditions.
3. **Paliers nommés** (Incarnam, Astrub, Amakna, Frigost I/II/III, dimensions, Eliocalypse…), définis en phase 1 à partir des données.

Toute tranche est personnalisable.

## 6. Profil joueur

Plusieurs profils locaux (localStorage), partageables par URL ou export JSON. Chaque champ a un défaut neutre :
- serveur (Draconiros par défaut) ;
- niveau, classe, abonné ou non, accès débloqués ;
- team : N personnages, chacun avec niveau, PP, élément principal et dégâts moyens par tour ;
- bonus par défaut : étoiles, challenges, événements ;
- mode de prix et surcharges ;
- objectifs : pondération kamas / XP / ressources, ressources recherchées ;
- préférence de risque (régulier / jackpot), temps de jeu par jour ;
- zones exclues, favoris, poids d'apparition personnalisés ;
- modèle de drop, ses paramètres et les relevés de calibrage.

## 7. Pages

1. **Accueil « Où farmer maintenant ? »** : top 5 pour le profil (kamas/h avec intervalle, XP/h, confiance), une phrase d'explication par recommandation, alertes (ressource en hausse, prix ancien, zone saisonnière ouverte).
2. **Explorateur de lieux** : tableau virtualisé, triable et filtrable ; graphiques (classement, nuage « rentable × rapide », rentabilité selon le niveau, boîtes à moustaches Monte-Carlo).
3. **Fiche lieu** : monstres avec poids éditables, drops avec mes %, cascade de la valeur, confiance des prix, mini-carte, historique de valeur, lieux similaires.
4. **Carte du monde** ([carte.md](research/carte.md)) : grille vectorielle par sous-zone, choroplèthe des kamas/h, couches (XP, donjons, zaaps, récoltables, ressource ciblée), bascule entre super-zones, panneau latéral.
5. **Bestiaire** : grades, résistances, PV effectifs selon mon élément, drops avec mes %, localisation, valeur, profil jackpot ou régulier.
6. **Fiche objet** : historique de prix multi-sources (bande p25–p75), écart entre sources, tendance, meilleurs monstres et lieux pour l'obtenir, recettes qui l'utilisent, recyclage et brisage, **saisie de prix en 10 secondes**.
7. **Économie du serveur** : hausses et baisses, volatilité, couverture et fraîcheur, comparaison entre serveurs.
8. **Donjons** : calculateur de run et classement.
9. **Simulateur** : N combats, histogramme des gains, probabilité de dépasser X kamas.
10. **Comparateur** : 2 à 4 lieux ou monstres côte à côte.
11. **Journal de farm** : sessions saisies à la main ; réel contre attendu ; calibrage automatique des temps, du drop et des poids d'apparition.
12. **Qualité des données** : couverture par source et par serveur, fraîcheur, désaccords, objets sans prix qui pèsent lourd, santé de la collecte.
13. **Méthodologie** : formules, hypothèses, versions des modèles, sources, crédits, journal des changements.

## 8. Interface

Thème clair et sombre, responsive (utilisable sur téléphone en jeu), filtres instantanés avec l'état dans l'URL, recherche `Ctrl+K`, nombres au format français avec unités (kamas, /h, /combat, /monstre), infobulle de définition pour chaque indicateur, « Pourquoi ? » sur chaque gros chiffre, palette lisible par les daltoniens avec vue tableau, squelettes de chargement, erreurs gérées par bloc, PWA en option.

## 9. Données et stockage **[modifié]**

Voir la [décision 0005](decisions/0005-stockage-publication.md) : données de jeu normalisées en JSON versionné, historique des prix dans SQLite (`node:sqlite`, sans Drizzle), publication dans la release GitHub `data`. Les tables ci-dessous restent la cible logique ; seules `price_observations`, `source_health` et `meta` sont dans SQLite.


Tables SQLite (Drizzle) : `game_versions`, `servers`, `sources`, `items`, `item_types`, `recipes`, `recipe_ingredients`, `monsters`, `monster_grades`, `monster_drops`, `areas`, `super_areas`, `subareas`, `subarea_monsters` (avec `weight`), `map_positions`, `dungeons`, `dungeon_rooms`, `price_observations`, `price_estimates`, `source_health`.

Exports : paquets par serveur et par version du jeu, compressés, découpés par plage de niveau, avec un manifeste (dates, sommes de contrôle). Validation Zod à l'export **et** au chargement.

## 10. Tests

- Moteur : tests unitaires par formule ; cas de référence issus du calibrage ; tests de propriétés (plus de PP ne baisse jamais la chance) ; non-régression sur données figées.
- Collecte : tests de chaque adaptateur sur réponses enregistrées ; alerte si le format change ou si la couverture chute.
- Ordres de grandeur du prototype (contrôle de cohérence, avec `linear-legacy`, médiane et mêmes exclusions, à 100 PP) : ~450 kamas par monstre en 1–20, ~2 300 en 200 ; Typhomet ~6 450, Drakoalak ~5 300. Les prix ont bougé depuis : ce sont des ordres de grandeur, pas des valeurs attendues.
- Bout en bout (Playwright) : charger le site, changer de profil, ouvrir une fiche lieu, la carte, une fiche objet.

## 11. Performance

Un serveur tient en quelques Mo compressés. Un recalcul après un changement de PP prend moins de 200 ms dans le worker. Calculs mémorisés par (profil, serveur, version des prix).

## 12. Juridique et éthique

Site de fan non commercial, « non affilié à Ankama », crédits visibles. Autorisations des sources avant publication. Aucun outil qui interagit avec le client du jeu. Aucune donnée personnelle collectée : les profils restent dans le navigateur.

## 13. Feuille de route

| Phase | Contenu | Fini quand |
|---|---|---|
| 0 — Cadrage | Questions, recherche, squelette, CI | Rapports écrits, inconnues paramétrées, `pnpm test` vert |
| 1 — Données | Adaptateur dofusdude, SQLite, adaptateur Huzounet, exports, Action planifiée ([plan](plan/phases-0-1.md)) | Export complet et validé, produit automatiquement chaque jour, avec l'historique des prix |
| 2 — Moteur v1 | Prix robustes, `linear-legacy` puis `dofus3-v1`, valeurs de monstre et de zone, traces | Cohérence avec le prototype ; 5 relevés de calibrage reproduits à ±1 point |
| 3 — Site minimal | Profil, explorateur, fiches lieu, monstre et objet, saisie de prix, méthodologie | Meilleur spot trouvé en moins de 30 s ; chaque chiffre a son « Pourquoi ? » |
| 4 — Carte | Grille vectorielle, choroplèthe, couches, panneau | |
| 5 — Multi-sources | Sources autorisées, consensus, qualité des données | |
| 6 — Modèle avancé | Monte-Carlo, temps, XP, donjons, accessibilité, journal et calibrage | |
| 7 — Finitions | Économie, simulateur, comparateur, PWA, déploiement | |
