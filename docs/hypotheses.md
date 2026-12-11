# Hypothèses

Toute valeur de jeu inconnue devient un **paramètre** avec un défaut, listé ici et marqué « hypothèse » dans l'interface. Un paramètre passe à « confirmé » quand une source officielle ou un calibrage en jeu le valide. Dans ce cas, on note la source et la date.

Statuts : `hypothèse` · `calibré` (par relevés en jeu) · `confirmé` (source officielle).

## Drop

| Id | Paramètre | Défaut | Statut | Justification |
|---|---|---|---|---|
| H-DROP-01 | Modulation de la PP selon l'écart de niveau : `d0` (début), `d1` (PP sans effet), forme | `d0 = 0`, `d1 = 50`, linéaire | hypothèse | Principe confirmé (2.64), courbe non publiée. Le seuil de 50 vient d'une source communautaire |
| H-DROP-02 | Poids `w` des bonus non maîtrisables (étoiles, challenges, Almanax…) | 1 | hypothèse | Réduit depuis la 2.64, valeur inconnue |
| H-DROP-03 | `count` = maximum d'exemplaires par combat, 63 = illimité | — | hypothèse | 94 % des lignes à 63, 779 lignes à 1 |
| H-DROP-04 | `disableDropModificator = 1` = taux fixe (ni PP, ni bonus) | — | hypothèse | Cohérent avec les objets à taux fixe |
| H-DROP-05 | Niveau de référence pour l'écart : niveau du personnage contre niveau du grade du monstre | — | hypothèse | Plusieurs variantes possibles (plus haut de l'équipe, moyenne des monstres) |
| H-DROP-06 | Courbe ou plafond de la PP | aucun plafond | hypothèse | Une « limite à 400 » est citée sans source vérifiable |
| H-DROP-07 | Répartition des drops limités | `independent-capped` | hypothèse | Sources contradictoires (2014 : la plus haute PP d'abord ; 2026 : tirages relancés) |
| H-DROP-08 | Équipements aléatoires de la 3.4 | exclus | hypothèse | Absents des données du client : `random_drop_groups.json` décrit le contenu d'objets à ouvrir (2 objets par groupe en moyenne), pas des drops de monstres. Mécanique probablement côté serveur |
| H-DROP-09 | Drops `specificDropCoefficient` avec `ST=2` | ignorés en PvM | confirmé (données) | `ST=2` = « Combat Kolizeum » d'après `server_game_types.json` |
| H-DROP-10 | Drops `globalDrops`, drops avec critères, `temporisDrops` | exclus par défaut, interrupteur | hypothèse | Événements, quêtes, conditions personnelles |

## XP

| Id | Paramètre | Défaut | Statut | Justification |
|---|---|---|---|---|
| H-XP-01 | Part de l'XP d'un membre = son niveau ÷ somme des niveaux des membres comptés (niveau > 1/3 du plus haut) | — | hypothèse | Règle du tiers : devblog 2011 ; la part au prorata du niveau est déduite |
| H-XP-02 | Multiplicateur selon la taille de l'équipe | 1 pour toutes les tailles | hypothèse | Table non sourcée, à calibrer avec l'aperçu en jeu |
| H-XP-03 | Pénalité d'écart de niveau équipe / monstres | 1 jusqu'à 10 %, puis −1 % par % d'écart (plancher 0,1) | hypothèse | Règle des 10 % : devblog 2011 ; la pente est inventée et doit être calibrée |

## Données de jeu

| Id | Paramètre | Défaut | Statut | Justification |
|---|---|---|---|---|
| H-DATA-01 | Décodage de `m_flags` des monstres : bit 2 = boss, bit 3 = archimonstre, bit 4 = monstre de quête | — | hypothèse forte | Déduit des données : bit 2 présent chez 100 % des boss de donjon et 1 % des autres ; bit 3 chez 100 % des archimonstres et 0 % des autres ; bit 4 chez 98 % des monstres des races « Monstres de quête » |

## Zones et combats

| Id | Paramètre | Défaut | Statut | Justification |
|---|---|---|---|---|
| H-ZONE-01 | Poids d'apparition des monstres d'une sous-zone | uniforme | hypothèse | Absent des données |
| H-ZONE-02 | Taille des groupes | uniforme de 1 à 8 | hypothèse | Absent des données |
| H-ZONE-03 | Exclusion des apparitions rares : niveau à plus de 40 de la médiane de la zone, nom commençant par « Coffre », race Poutchs, boss, archimonstres, monstres de quête | activée, interrupteur | hypothèse | Règles du prototype |
| H-ZONE-04 | Probabilité qu'un archimonstre remplace son monstre | 0 | hypothèse | Inconnue |
| H-KAMAS-01 | Kamas lâchés par monstre | 0 (désactivé) | hypothèse | Aucune donnée |
| H-TIME-01 | Durée d'un tour de team | 20 s | hypothèse | À calibrer par le journal |
| H-TIME-02 | Temps hors combat entre deux combats | 30 s | hypothèse | À calibrer par le journal |
| H-SRV-01 | Type de serveur des 13 serveurs | Classique | hypothèse | Correspondance serveur → type à vérifier |

## Prix

| Id | Paramètre | Défaut | Statut | Justification |
|---|---|---|---|---|
| H-PRICE-01 | Demi-vie de la pondération temporelle | 14 jours | hypothèse | Choix de conception (SPEC 5.1) |
| H-PRICE-02 | Filtre des valeurs aberrantes | MAD, seuil 3,5 | hypothèse | Valeur standard (Iglewicz & Hoaglin) |
| H-PRICE-03 | Bruit de saisie | prix unitaire ≤ 1 kama rejeté | hypothèse | Observé par le prototype |
| H-PRICE-04 | Liquidité estimée | fréquence des relevés sur 30 jours | hypothèse | Aucune source ne donne de volumes |
| H-PRICE-05 | Prix « fiable » | au moins 2 relevés, le dernier de moins de 45 jours | hypothèse | Règle du prototype ; remplacée par le score de confiance en phase 2 |
