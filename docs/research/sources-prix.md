# Recherche : sources de prix

*Rapport de phase 0 — 11 décembre 2026.*

> **Mise à jour du 11/12/2026** : projet perso, donc pas d'autorisation demandée. Huzounet est collecté chaque jour ; les sources qui interdisent ou bloquent l'accès automatisé ne le sont pas. Voir la [décision 0003](../decisions/0003-sources-prix-autorisations.md) révisée.

## Conclusion (évaluation initiale)

1. **Aucune source de prix n'est utilisable sans autorisation.** Celles qui ont des conditions interdisent la réutilisation ou l'extraction automatisée sans accord écrit. Les autres ne disent rien de leur méthode ni de leurs conditions.
2. **Plusieurs sites bloquent les agents automatisés** (réponse 403 : MizanBot, Astrub.net, Kamaradar). Je n'ai pas pu les évaluer : il faut les regarder toi-même dans un navigateur.
3. Conséquence pour la feuille de route : la **saisie de prix perso** devient la première source, utilisable tout de suite. Les adaptateurs externes sont codés et testés sur des réponses enregistrées, mais **désactivés tant que l'autorisation n'est pas obtenue** (voir [décision 0003](../decisions/0003-sources-prix-autorisations.md)). Les messages à envoyer sont dans [docs/contacts/messages.md](../contacts/messages.md).

## Tableau d'évaluation

| Source | Données | Collecte | API | Conditions | Contact | Verdict |
|---|---|---|---|---|---|---|
| **Huzounet** | Prix par serveur, historique des relevés avec lots x1 à x1000, `support`, `stale`, recyclage, craft | Non indiquée (bouton « Contribution ») | Non documentée : `/api/market/prices`, 50 objets au maximum par requête (vérifié le 11/12/2026 : fonctionne) | Mentions légales : « Toute reproduction ou réutilisation sans autorisation préalable est interdite » (contenus de l'équipe). Pas de CGU sur les données. robots.txt sans restriction | Discord `discord.com/invite/huz`, X `@huzounet`. Éditeur : Huz Studio SAS | **Meilleure source technique. Demander l'autorisation avant toute collecte automatisée** |
| **MizanBot** (hdv.mizanbot.net) | D'après ton document : lots x1 à x1000, moyenne, âge, historique, mise à jour quotidienne | D'après ton document, « des bots ». **Si ce sont des bots en jeu, c'est contraire aux CGU d'Ankama** | ? | ? (403) | ? | **À vérifier par toi. Exclu par défaut** tant que la méthode n'est pas claire |
| **Astrub.net** | D'après ton document : prix datés, couverture par serveur (22 % sur Draconiros), 30 jours d'historique | ? | ? | ? (403) | ? | À vérifier par toi |
| **Kamaradar** | D'après ton document : prix, historique, brisage, craft | ? | ? | ? (403) | ? | À vérifier par toi |
| **DofusTeam** | Prix par serveur et par lot de 1, 10, 100 ou 1000, verdict sur 90 jours, 195 donjons, suivi de farm | Communautaire : le scanner HDV lit des **captures d'écran** par OCR, « il n'interagit jamais avec le client du jeu » | Non publique (`/api/` interdite dans robots.txt) | CGU (26/11/2026), art. 6 : extraction automatisée et réutilisation de la base ou des calculs **interdites sans autorisation écrite**. Entraînement d'IA interdit. robots.txt bloque les robots IA | contact@dofusteam.fr, Discord `discord.gg/uxAj9SWvPn` | Méthode propre. **Demander l'autorisation**. Concurrent direct sur le suivi de farm |
| **KamaMaster** | Prix des runes par rune et par serveur (actuel, min, moyen, max), brisage, 13 serveurs | « analyse automatiquement les prix HDV », « actualisés quotidiennement ». **Méthode non dite** | Non | Aucune (mentions légales encore vides) | contact@kamamaster.fr | Utile pour le brisage. **Demander la méthode et l'autorisation** |
| **Metamob** | Archimonstres, zones et sous-zones des monstres. **Pas de prix** | Déclaratif (joueurs), données de jeu de DofusDB et Solomonk | Oui : `metamob.fr/api/v1`, clé personnelle, 60 requêtes/min | CGU : pas d'extraction hors API, clé à ne jamais publier, réutilisation non privée = demander | Discord `discord.gg/Fda8ABtVS5` | Pour les archimonstres plus tard (phase 6). Pas une source de prix |
| **Mes relevés** | Ce que tu vois à l'HDV | Saisie manuelle | — | — | — | **Première source, prioritaire quand elle est récente** |

## Points d'attention

- **Robots et agents IA** : DofusTeam bloque explicitement les robots IA (dont ceux d'Anthropic). Astrub.net, Kamaradar et MizanBot refusent les accès automatisés. Ces souhaits sont à respecter : je ne lirai pas leurs données. Le pipeline de collecte, lui, est un script classique et pas un agent IA. Cette différence est à préciser dans les demandes d'autorisation.
- **Données issues de bots** : utiliser des prix collectés par un bot en jeu, même indirectement, va contre l'esprit de la règle « aucun outil qui interagit avec le client ». À trancher quand on saura comment MizanBot collecte.
- **Débit** : au plus 1 requête par seconde et par source, User-Agent `Farmdex/<version> (+https://github.com/MatheoCarval/farmdex)`, cache de 6 h minimum.

## Modèle de prix retenu (inchangé par cette recherche)

Toutes les sources sont normalisées en `PriceObservation` (prix unitaire, taille de lot, date, source). L'estimateur est une médiane pondérée dans le temps (demi-vie de 14 jours) après filtrage MAD. Le consensus multi-source et le score de confiance suivent la section 5.1 de la [SPEC](../SPEC.md). Les relevés Huzounet montrent pourquoi il faut garder la taille de lot. Exemple du 11/12/2026 sur Draconiros pour un même objet : 6,99 k/u en lot de 100, 5,9 k/u en lot de 10, 9,996 k/u en lot de 1000.

## À faire par toi (5 minutes)

1. Ouvrir hdv.mizanbot.net, astrub.net et kamaradar.com dans ton navigateur. Noter pour chacun : comment les prix sont collectés, s'il y a des CGU, une API, un contact.
2. Envoyer les messages de [docs/contacts/messages.md](../contacts/messages.md) (Huzounet en premier).
