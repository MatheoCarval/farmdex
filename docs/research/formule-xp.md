# Recherche : formule d'expérience

*Rapport de phase 0 — 11 décembre 2026.*

## Conclusion

**La formule d'XP complète n'est publiée nulle part de façon fiable.** Les sources lisibles donnent les ingrédients et quelques règles, pas les coefficients. Comme pour le drop : modèle paramétré, puis calibrage. Ici le calibrage est facile, car **le jeu affiche l'XP prévue au survol d'un groupe de monstres** (seul et en groupe).

## Ce qui est établi

| Règle | Détail | Source |
|---|---|---|
| Ingrédients de la prévisualisation | Niveau du personnage, sagesse, étoiles du groupe, XP cédée à la guilde et à la monture. **Les challenges ne sont pas inclus** (ils sont tirés au début du combat) | Devblog relayé par JOL, patch 2.3.5 (13/06/2011) |
| Membres comptés dans le ratio de groupe | « son niveau doit être supérieur au tiers du niveau du personnage le plus expérimenté » | idem |
| Écart de niveau équipe / monstres | XP optimale quand la somme des niveaux de l'équipe ne s'écarte pas de plus de 10 % du niveau total du groupe de monstres. Au-delà, l'XP baisse | idem |
| Bonus de compte | Personnages de plus haut niveau sur le même compte et le même serveur : +100 % (1), +200 % (2), +300 % (3 ou plus) | JOL « Les bases du combat » (2014-2016), actualité non vérifiée |
| 3.7 (oct. 2026) | Un combat perdu ne rapporte plus d'XP. L'XP de raid est proportionnelle au niveau du personnage | dofuspourlesnoobs MAJ 3.7 (résumé) |
| 3.8 (déc. 2026) | Le Dofus de la Source donne +5 % d'XP | dofuspourlesnoobs MAJ 3.8 (résumé) |

## Données disponibles

- `monsters.json` : `xp` et `wisdom` par grade (ex. Drakoalak grade 1 : niveau 90, 25 200 XP).
- `char_xp_mappings.json` : table d'XP par niveau du personnage (utile pour « temps pour monter de niveau »).

## Inconnues

- Le multiplicateur selon la taille de l'équipe : une table circule dans la communauté, mais je ne l'ai trouvée dans aucune source lisible. **Non reprise.**
- L'effet exact de la sagesse, la pénalité d'écart de niveau, la part de chaque membre.

## Modèle proposé : `xp-param-v1`

```
XP_base     = Σ xp(monstre, grade)
part        = niveau_perso / Σ niveaux des membres comptés        (H-XP-01)
coef_equipe = table[nb membres comptés]                           (H-XP-02 : 1 partout tant que non calibré)
coef_niveau = f(Σ niveaux équipe / Σ niveaux monstres)            (H-XP-03 : 1 si l'écart est ≤ 10 %, puis décroissance linéaire réglable)
XP_perso    = XP_base × part × coef_equipe × coef_niveau × (1 + sagesse/100) × (1 + étoiles) × (1 + challenges) × (1 + bonus_compte) × (1 + autres)
```

**Calibrage** : dans le journal de farm, noter l'XP affichée au survol (solo et en groupe), la composition du groupe de monstres, puis l'XP réellement gagnée. Trois ou quatre relevés suffisent pour fixer `coef_equipe` pour ta taille d'équipe.

## Sources

- [JOL — Devblog : prévisualisation des gains d'expérience](https://dofus.jeuxonline.info/actualite/31606/devblog-previsualisation-gains-experience) (13/06/2011)
- [JOL — Le gain d'expérience dans la mire des développeurs](https://dofus.jeuxonline.info/actualite/31261/gain-experience-mire-developpeurs) (16/05/2011)
- [JOL — Les bases du combat](https://dofus.jeuxonline.info/article/1720/bases-combat) (2014, mis à jour 2016)
- [dofuspourlesnoobs — MAJ 3.7](https://www.dofuspourlesnoobs.com/mise-a-jour-307.html) (04/10/2026), [MAJ 3.8](https://www.dofuspourlesnoobs.com/mise-a-jour-308.html)
- Illisible pour un agent (402) : [Dofus Wiki — Experience](https://dofuswiki.fandom.com/wiki/Experience). Elle contient peut-être la table : à vérifier toi-même.
