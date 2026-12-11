# 0003 — Sources de prix

*Statut : acceptée — 11/12/2026, révisée le même jour (projet perso).*

## Contexte

Première version : chaque source restait désactivée tant que son propriétaire n'avait pas donné son accord écrit. Tu as tranché : **c'est un projet perso, pas besoin d'autorisation**.

## Décision

1. **Huzounet est activé** : collecte quotidienne des 13 serveurs, au plus 1 requête par seconde, User-Agent `Farmdex/<version> (+https://github.com/MatheoCarval/farmdex)`. Les objets suivis sont ceux que lâchent les monstres, les clés de donjon et leurs ingrédients (3 054 objets avec les données 3.8.4.8, soit 62 requêtes par serveur).
2. La **saisie de prix perso** reste une source : fichier JSON exporté par le site, réimporté par `cli import-manual`.
3. **Non collectées**, parce qu'elles interdisent ou bloquent l'accès automatisé :
   - DofusTeam : ses CGU interdisent l'extraction automatisée et son robots.txt bloque les robots IA ;
   - MizanBot, Astrub.net, Kamaradar : réponse 403 aux accès automatisés.
   Si l'une d'elles ouvre une API ou un export, il suffira d'ajouter un adaptateur.
4. Les messages de [docs/contacts/messages.md](../contacts/messages.md) restent disponibles si un jour le site devient public, mais ils ne sont plus nécessaires.
5. Chaque collecte enregistre son état par source et par serveur (`source_health`) : couverture, nouveaux relevés, rejets. Une baisse de couverture de plus de 20 points ou un changement de format déclenche une alerte dans l'action GitHub.
