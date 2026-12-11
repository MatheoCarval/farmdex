# Recherche : données manquantes

*Rapport de phase 0 — 11 décembre 2026. Chaque inconnue reçoit un paramètre et une valeur par défaut, listés dans [docs/hypotheses.md](../hypotheses.md).*

| Donnée | Ce qu'on a | Décision |
|---|---|---|
| **Poids d'apparition** des monstres d'une sous-zone | `subareas.monsters` donne seulement la liste. Aucune probabilité dans les données du client : le serveur gère le spawn | Uniforme par défaut (H-ZONE-01), poids éditables par sous-zone, calibrage par le journal de farm (monstres rencontrés) |
| **Taille et composition des groupes** | Rien dans les données | Défaut : taille uniforme de 1 à 8 (H-ZONE-02), réglable par zone. Journal de farm pour calibrer |
| **Apparitions rares** (monstres hors niveau, coffres) | Même liste que les monstres courants | Règles d'exclusion du prototype (H-ZONE-03), affichées et désactivables |
| **Archimonstres** | `correspondingMiniBossId` relie monstre et archimonstre. Pas de taux d'apparition | Désactivés par défaut. Probabilité réglable (H-ZONE-04, défaut 0) |
| **Kamas lâchés** | Aucun champ dans `monsters.json` | Désactivé par défaut (H-KAMAS-01). Saisie possible dans le journal de farm |
| **Durée des combats** | Rien (dépend de la team) | PV effectifs ÷ dégâts par tour × durée d'un tour (H-TIME-01, 20 s par tour de team) + temps hors combat par zone (H-TIME-02, 30 s). Calibrage par le journal |
| **Formule de drop actuelle** | Voir [formule-drop.md](formule-drop.md) | Modèle `dofus3-v1` paramétré + calibrage en jeu |
| **Formule d'XP** | Voir [formule-xp.md](formule-xp.md) | Modèle `xp-param-v1` + calibrage par l'aperçu en jeu |
| **Sens des critères de drop** | Chaînes comme `PL<50&PB!536` | Table de traduction à écrire en phase 1. Tout drop avec critère est « conditionnel », mis de côté par défaut |
| **Équipements aléatoires** (3.4) | `random_drop_groups.json` | À étudier en phase 1. Exclus du calcul tant que ce n'est pas compris (H-DROP-08) |
| **Type de serveur** des 13 serveurs | Types dans `server_game_types.json`, pas la correspondance avec les serveurs | Table manuelle dans `packages/schema`, à vérifier (H-SRV-01 : tous « Classique » en attendant) |
| **Prérequis d'accès** (quêtes Frigost, dimensions…) | `subareas.basicAccountAllowed` (abonnement) ; quêtes dans `questsIds` / critères | Liste manuelle des paliers à cocher dans le profil (phase 6) |
| **Liquidité** (volumes vendus) | Aucune source ne donne de volumes | Approximation : fréquence des relevés (H-PRICE-04). Plafond de liquidité désactivé par défaut |
