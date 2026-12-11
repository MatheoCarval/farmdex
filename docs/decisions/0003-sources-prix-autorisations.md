# 0003 — Sources de prix : autorisation d'abord, saisie perso en premier

*Statut : acceptée — 11/12/2026.*

## Contexte

Le dépôt est public et le site le sera aussi. Les sources de prix évaluées ([rapport](../research/sources-prix.md)) n'ont pas d'API officielle, et celles qui ont des conditions interdisent la réutilisation ou l'extraction automatisée sans accord écrit.

## Décision

1. **Chaque adaptateur de prix a un drapeau `enabled`, à `false` par défaut.** Il passe à `true` seulement quand l'autorisation écrite du propriétaire est obtenue. L'accord est archivé dans `docs/contacts/autorisations.md` (date, personne, conditions).
2. Les adaptateurs sont **développés et testés sur des réponses enregistrées** (fixtures). Les fixtures ne contiennent que quelques objets, anonymisés si besoin. Aucune collecte en masse avant l'accord.
3. La **saisie de prix perso** (manuelle, dans le site) est la première source de prix. Elle est stockée dans le navigateur, exportable en JSON.
4. **MizanBot est exclu** tant qu'on ne sait pas comment ses données sont collectées. Des bots en jeu seraient incompatibles avec nos règles.
5. L'assistant (Claude) ne lit jamais les sites qui bloquent les agents IA (robots.txt ou 403). Leur évaluation est faite à la main par toi.
6. Règles de collecte, une fois l'accord obtenu : au plus 1 requête par seconde et par source, User-Agent `Farmdex/<version> (+https://github.com/MatheoCarval/farmdex)`, cache de 6 h minimum, et le respect de toute condition posée par la source.

## Conséquences

- La phase 1 produit un export complet des **données de jeu**. L'export des **prix** ne contient d'abord que les prix saisis à la main, puis ceux des sources autorisées.
- Le critère de fin de la phase 1 (« export Draconiros complet avec historique des prix ») dépend de la réponse de Huzounet. Voir le [plan](../plan/phases-0-1.md).
