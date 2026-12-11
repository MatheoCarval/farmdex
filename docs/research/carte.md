# Recherche : carte du monde

*Rapport de phase 0 — 11 décembre 2026.*

## Données disponibles (dofusdude 3.8.4.8)

- `maps_information.json` : 15 686 maps avec `posX`, `posY`, `subAreaId` et `worldMap`. Une map est une case de la grille.
- `superareas.json` : `worldmapId` et `hasWorldMap` par super-zone (Monde des Douze, Incarnam, dimensions…). Une carte par `worldMap`.
- `subareas.json` : `bounds`, `shape` (contour), `mapIds`, `neighbors`, `associatedZaapMapId`, `customWorldMapId`, `displayOnWorldMap`.
- `worldmap_images.tar.gz` (1,8 Go) : les images de la carte du monde du client.

## Projection

Leaflet en `CRS.Simple` : une map = un carré de 1×1 unité, `x = posX`, `y = −posY`. L'axe Y du jeu va vers le bas, d'où l'inversion. Un calque par `worldMap`, avec une bascule entre super-zones. Plusieurs maps peuvent partager les mêmes coordonnées (intérieurs, étages) : on garde celles de la `worldMap` affichée et on dédoublonne par `(worldMap, posX, posY)`, en préférant les maps extérieures.

## Approche recommandée

1. **Phase 4a, vectorielle** : grille de cases colorées par sous-zone, puis choroplèthe des kamas/heure. Contours de sous-zones calculés à partir des cases (ou de `shape`). Léger (quelques centaines de Ko en GeoJSON), aucune image, aucune question de droits. Rendu en canvas Leaflet : 15 000 rectangles, c'est fluide.
2. **Phase 4b, images en option** : fond de carte tiré de `worldmap_images`, découpé en tuiles par notre pipeline (zooms 0 à 4, WebP). **Taille à surveiller** : GitHub Pages limite un site à 1 Go. Il faudra réduire, ou héberger les tuiles ailleurs (Cloudflare R2, palier gratuit de 10 Go).

## Droits

- Les images sont la propriété d'Ankama. dofusdude les redistribue ; DofusDB et Huzounet les affichent avec la mention « Certaines illustrations sont la propriété d'Ankama Studio et de Dofus - Tous droits réservés ».
- **Je n'ai pas pu lire la politique d'Ankama sur les sites de fans** : ankama.com et dofus.com refusent les accès automatisés, et aucune recherche n'a trouvé de « charte fansite ». À vérifier par toi dans les CGU, ou en demandant au support Ankama (message prêt dans [docs/contacts/messages.md](../contacts/messages.md)).
- En attendant : la carte vectorielle n'utilise aucune image Ankama. Les icônes de monstres et d'objets sont affichées avec la mention ci-dessus et « site non affilié à Ankama ».
