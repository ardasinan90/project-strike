# PROJECT STRIKE — Refonte visuelle V3

## Modifications
- Personnages 3D enrichis : plaques d'armure en couches, épaulières, renforts de genoux,
  sangles, poches tactiques, semelles renforcées et modules de torse.
- Nouveaux détails cosmétiques activables par skin : capes, foulards, masques à filtres,
  modules lumineux, sacs/rigs dorsaux, bandes de casque et éléments d'épaules.
- Les dix skins ont reçu des palettes, matériaux et accessoires plus distinctifs.
- Matériaux d'armure et de finitions améliorés avec davantage de métal et de clearcoat.
- Vignettes de skins recalculées depuis les modèles 3D : résolution augmentée,
  éclairage de studio renforcé, ombres douces et socle de présentation.
- Lobby : éclairage de personnage plus cinématique et ambiance rouge/violet renforcée.
- Interface des skins : cartes plus premium, portraits mieux cadrés, bordures et effets
  de sélection affinés, meilleure finition responsive.

## Fonctionnement
Les portraits de skins sont générés par le jeu à partir des modèles 3D. Ils ne sont pas
des images statiques séparées : les améliorations des modèles se répercutent donc dans
les vignettes et dans le lobby.

Les skins restent purement cosmétiques et ne modifient aucune statistique de gameplay.

## Vérification
Le projet a été inspecté et les modifications sources ont été appliquées.
La compilation automatisée n'a pas pu être confirmée dans cet environnement car les
dépendances npm du projet n'étaient pas installées et l'installation a expiré.
À lancer localement : `npm install`, puis `npm run build` et `npm test`.
