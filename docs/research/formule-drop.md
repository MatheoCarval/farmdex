# Recherche : formule de drop (Dofus 3)

*Rapport de phase 0 — 11 décembre 2026 — version du jeu de référence : 3.8.4.8 (données dofusdude du 10/12/2026).*

## Conclusion en une phrase

**Aucune source publique ne donne la formule de drop actuelle.** Ankama a confirmé en 2022 que la prospection est modulée par l'écart de niveau, sans publier la courbe. Le moteur aura donc des **modèles paramétrés**, et les paramètres seront **calibrés sur les % affichés en jeu** (clic droit sur un monstre).

## 1. Ce qui est établi (sources concordantes)

| Point | Détail | Sources |
|---|---|---|
| Forme de base | `chance = taux_base × PP / 100`, plafonnée à 100 % | JOL (2014-2016), forum JOL « formules » (2009), papycha.fr (2026), dafous.app (2026) |
| Un tirage par personnage | Les jets sont indépendants : « les chances d'obtention de vos alliés n'influencent absolument pas les vôtres » | dofuspourlesnoobs « drop rare » (2026), papycha.fr (2026) |
| Challenges | Multiplicatif : `× (1 + bonus_challenge / 100)`. 1 challenge par combat, 2 en donjon et en arène | papycha.fr, JOL |
| Étoiles | Bonus de groupe qui augmente avec le temps : ~2 %/h ; 5 étoiles jaunes = +100 % (~2 j 2 h) ; 5 orange = +200 % (~4 j 4 h) | JOL « Prospection » (2014-2016) |
| Refonte 2.64 (mai 2022) | La prospection est désormais **modulée par l'écart de niveau** entre le personnage et les monstres (même principe que les idoles). Le poids des bonus « non maîtrisables » (Almanax, anomalies temporelles/étoiles, challenges, alliances) est réduit. Exemples officiels : un drop de niveau 200 passe de 15 % à 8,5 % ; un drop de niveau 110 baisse d'environ 20 %. **Courbe exacte non publiée.** | Gamosaurus (9-13/05/2022), qui reprend le devblog Ankama |
| Idoles | Supprimées du jeu | dofuspourlesnoobs « butin et prospection » (page marquée « plus à jour ») |
| Équipements (depuis 3.4, déc. 2025) | Tous les monstres peuvent lâcher des équipements à ±50 niveaux, à **taux fixe selon le niveau de l'objet, non affecté par la PP** (1 % pour les niveaux 1-59 … 0,01 % pour 181-200). Un monstre lâche au maximum **un objet par panoplie** et par combat | dofuspourlesnoobs « drop rare » (2026) |
| 3.6 (mai 2026) | Recherche de groupe en file aléatoire : +30 % de butin | dofus.com, résultats de recherche |
| 3.8 (déc. 2026) | Le mode aventure ne lâche aucune ressource. Les Dracorunes et leurs fragments sont affectés par la PP | dofuspourlesnoobs MAJ 3.8 (résumé) |

## 2. Ce que disent les données de jeu (dofusdude 3.8.4.8, analysé le 11/12/2026)

Le fichier `monsters.json` (5 205 monstres) contient 13 899 lignes `drops` normales, 29 852 lignes `globalDrops` et une liste `temporisDrops`.

| Champ | Observation | Interprétation retenue |
|---|---|---|
| `percentDropsForGrades[]` | Un taux par grade (ex. Drakoalak : 37 %, 6,12 %, 1 %) | Taux de base par grade |
| `count` | 63 pour 94 % des lignes, 1 pour 779 lignes, rarement 2, 4, 10 ou 100 | **Hypothèse H-DROP-03** : nombre maximal d'exemplaires par combat ; 63 = « illimité » (valeur sentinelle sur 6 bits) |
| `disableDropModificator` | 1 pour 315 lignes (2,3 %) | **Hypothèse H-DROP-04** : taux fixe, insensible à la PP et aux bonus |
| `specificDropCoefficient[]` | Une seule forme dans tout le jeu : critère `ST=2`, coefficient 0,2 (2 792 lignes) | `ST` = type de combat ou serveur. Dans `server_game_types.json`, l'id 2 est « **Combat Kolizeum** ». C'est un malus Kolizeum, **sans effet en PvM** |
| `criterions` | Clés les plus fréquentes : `PO` (objet possédé), `PL` (niveau), `Qo`/`Qa`/`Qf`/`Qs` (quêtes), `Sc`, `Mt`/`Ms`, `Pj`+`CU` (métiers), `DD`, `PB`, `Pm`, `Sv`… | Drops conditionnels, à mettre de côté par défaut (interrupteur dans l'interface). Une table de traduction des critères est à construire en phase 1 |
| `globalDrops` | Avec `receiverCriterion` : événements, Almanax, ressources globales | Exclus par défaut |
| `temporisDrops` | Propres au mode Temporis | Ignorés hors serveurs Temporis |
| `random_drop_groups.json` | Fichier séparé (137 Ko) | Probablement la mécanique d'équipements de la 3.4. **À étudier en phase 1** |

## 3. Ce qui reste inconnu

1. **La courbe de modulation de la PP selon l'écart de niveau.** Une source communautaire dit que la PP ne compte plus au-delà de 50 niveaux d'écart, mais rien d'officiel. On ne sait pas non plus quel niveau est utilisé (celui du personnage, du plus haut de l'équipe, moyen des monstres…).
2. **Le poids réduit des bonus non maîtrisables** depuis la 2.64.
3. **Un éventuel plafond ou rendement décroissant de la PP.** Un résultat de recherche cite « une limite à 400 », mais la page source n'a pas été trouvée. Non retenu, paramétré.
4. **L'ordre de répartition des drops limités** (`count` < 63). JOL (2014) : la plus haute PP est servie en premier, le percepteur en dernier. papycha.fr (2026) : pas de priorité, des tirages sont relancés jusqu'à respecter la limite. Les deux versions se contredisent.
5. **Le niveau de prospection minimal pour certains drops.** papycha.fr (2026) : « aucun drop n'est bloqué sous un certain seuil ». Retenu, à confirmer.
6. **Ce que montre exactement l'infobulle en jeu** : % avec la PP seule, ou PP et écart de niveau ? À vérifier au premier calibrage.

## 4. Modèles proposés pour le moteur

Tous les modèles prennent un `DropContext` : le personnage (niveau, PP), le monstre (grade, niveau), les bonus (étoiles, challenges, autres) et les paramètres du modèle. Ils renvoient `{ value, trace }`.

### `linear-legacy` (contrôle de cohérence, formule d'avant 2022)

```
p = min(1, taux_base × PP/100 × (1 + étoiles) × (1 + challenges) × (1 + autres))
```
Si `disableDropModificator` vaut 1 : `p = taux_base`.

### `dofus3-v1` (paramétré, par défaut une fois calibré)

```
Δ      = max(0, niveau_perso − niveau_monstre)                (H-DROP-05 : niveau de référence)
m(Δ)   = 1 si Δ ≤ d0 ; 0 si Δ ≥ d1 ; linéaire entre les deux (H-DROP-01 : d0 = 0, d1 = 50)
PPeff  = 100 + (PP − 100) × m(Δ)                              (seule la part au-dessus de 100 est modulée)
PPeff  = courbe(PPeff), identité par défaut, plafond optionnel (H-DROP-06)
bonus  = 1 + w × [(1 + étoiles)(1 + challenges)(1 + autres) − 1]   (H-DROP-02 : w = 1 tant que non calibré)
p      = min(1, taux_base × PPeff/100 × bonus)
```

Chaque paramètre (`d0`, `d1`, forme de `m`, `w`, plafond de PP) est réglable dans le profil et marqué « hypothèse » dans l'interface.

### Drops limités (`count` < 63)

Deux stratégies au choix : `pp-desc` (historique) et `independent-capped` (tirages indépendants, puis répartition aléatoire jusqu'à respecter la limite). Par défaut : `independent-capped` (H-DROP-07). Pour la valeur espérée, avec N personnages ayant chacun une chance pᵢ et une limite k :
`E[gagnés] = E[min(k, Σ Bernoulli(pᵢ))]`, calculé exactement par convolution (N ≤ 8).

## 5. Protocole de calibrage (à faire en jeu)

Pour chaque relevé, noter : monstre, grade (si visible), objet, **% affiché**, PP du perso, niveau du perso, et si l'on est en groupe.

1. **Linéarité de la PP** : même monstre de ton niveau, 3 relevés avec des PP différentes (changer d'équipement). Pour un drop au taux de base B, on attend `B × PP/100`.
2. **Écart de niveau** : même PP, monstres de 0, 10, 20, 30, 40, 50 et 60 niveaux de moins que toi. C'est ce qui donne la courbe `m(Δ)`.
3. **Taux fixes** : un objet avec `disableDropModificator = 1` doit afficher son taux de base quelle que soit la PP.
4. **Équipements** (depuis 3.4) : vérifier qu'ils ne bougent pas avec la PP.

Avec 10 à 15 relevés, on peut ajuster `d0`, `d1` et la forme de `m`. Critère de la phase 2 : 5 cas reproduits à ±1 point de %.

## Sources

- [Gamosaurus — DOFUS 2.64 : refonte de la prospection, du drop et des idoles](https://www.gamosaurus.com/jeux/dofus/dofus-2-64-refonte-de-la-prospection-du-drop-et-des-idoles) (09/05/2022)
- [JeuxOnLine — Prospection](https://dofus.jeuxonline.info/article/2084/prospection) (2014, mis à jour 2016)
- [Forum JOL — Les formules de calcul dans Dofus](https://forums.jeuxonline.info/sujet/801243-9/les-formules-de-calcul-dans-dofus) (2009)
- [papycha.fr — Guide : le drop](https://papycha.fr/guide-le-drop/) (avril 2026, mis à jour en août 2026 ; écrit pour Dofus Touch, à prendre avec précaution)
- [dofuspourlesnoobs — Le drop rare](https://www.dofuspourlesnoobs.com/drop-rare.html) (2026)
- [dofuspourlesnoobs — Butin et prospection](https://www.dofuspourlesnoobs.com/butin-et-prospection.html) (marquée « plus à jour »)
- [dafous.app — Calculateur de drop Dofus Unity](https://dafous.app/unity/drop-calculator) (2026 ; incohérence interne : affiche ×2,05 pour 200 PP)
- Données de jeu : [dofusdude/dofus3-main](https://github.com/dofusdude/dofus3-main), version 3.8.4.8 (`monsters.json`, `server_game_types.json`)
- Illisibles pour un agent automatisé (403) : forum officiel dofus.com sur la 2.64, notes de patch 3.7 sur dofus.com, dofhub.com. **Ce sont les sources officielles à lire toi-même** si tu veux compléter ce rapport.
