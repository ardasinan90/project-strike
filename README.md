# PROJECT STRIKE

## Multijoueur en ligne

**Jouable :** Deathmatch (partie rapide publique, jusqu'à 10 joueurs) et parties
personnalisées (salle privée avec code, objectif et durée au choix).
**Pas encore :** Compétitif et Partie rapide 5v5 à manches (étape suivante).

Architecture (serveur autoritaire) :
- `server/` : serveur Node.js sans dépendance réseau (WebSocket écrit à la main),
  30 simulations/s, 20 instantanés/s. Il rejoue les commandes des joueurs avec la
  **même simulation que le client** (`src/shared/player.ts`), décide des tirs,
  dégâts, éliminations, réapparitions et scores.
- Compensation de latence (jusqu'à 250 ms) : le tir est vérifié contre la position
  que le tireur voyait à l'écran.
- Anti-triche de base : budget de temps (impossible d'aller plus vite que le temps
  réel ou de tirer plus vite que la cadence), armes et noms validés, limite de débit.
- Client : prédiction du joueur local + réconciliation, interpolation des autres
  joueurs (100 ms), reconnexion automatique avec reprise de sa place (60 s).

### Lancer en local
```bash
npm install
npm run server      # serveur sur ws://localhost:8080
npm run dev         # le jeu en local se connecte automatiquement à ce serveur
```

### Mettre le serveur en ligne (Render, gratuit)
1. Créer un compte sur https://render.com (« Sign in with GitHub »).
2. **New + → Blueprint**, choisir le dépôt `project-strike`, puis **Apply**
   (le fichier `render.yaml` configure tout).
3. Copier l'adresse du service, par exemple `https://project-strike-server.onrender.com`.
4. Dans le jeu : Jouer → Deathmatch → « Adresse du serveur » :
   `wss://project-strike-server.onrender.com`. Pour l'intégrer à la page publiée,
   ajouter la variable de dépôt `SERVER_URL` (Settings → Secrets and variables →
   Actions → Variables) avec cette adresse `wss://…`, puis relancer le déploiement.

L'offre gratuite de Render met le serveur en veille après 15 minutes sans joueur :
la première connexion peut alors prendre jusqu'à une minute.


## Refonte V3 — avancement

| Phase V3 | État |
|---|---|
| 1. Sauvegarde et audit | Fait — branche `sauvegarde-v2` |
| 2. Écran des modes | **Fait** : 5 grandes cartes illustrées (Compétitif, Partie rapide, Deathmatch, Entraînement, Personnalisée), joueurs, durée, sélection ; les modes en ligne sont verrouillés avec une explication |
| 3. Salon multijoueur | **Fait** : partie rapide Deathmatch, salles privées avec code, salon, hôte, reconnexion |
| 4. Phase d'achat et arsenal | **Fait** : 31 armes distinctes en 7 catégories, modèles 3D générés en code, images, aperçu rotatif, catalogue (recherche, filtres, tris, comparaison), menu d'achat (solde, chrono 30 s, remplacement, annulation), économie de manche testée. Validation locale en entraînement ; validation serveur quand le multijoueur existera |
| 5. Cartes (6) | À faire — Forge-7 seule pour l'instant |
| 6. Synchronisation multijoueur | **Fait** (Deathmatch) : serveur autoritaire, prédiction, interpolation, compensation de latence |
| 7. Optimisation mobile et tests | Continue — 42 tests |

Armes particulières : Requiem .50 Élite (tir à la tête mortel à toute distance),
Jugement RG (tir au corps mortel, mais 8 000 crédits, 1 balle par chargeur,
0,9 s de charge signalée par un son et un rayon visible, rechargement 4,5 s),
Fléau M6 (0,7 s de mise en rotation). Aucune arme ne traverse les murs.

Touches ajoutées : **B** rouvre l'armurerie en entraînement « accès libre ».


## Refonte V2 — avancement

| Phase V2 | État |
|---|---|
| 1. Diagnostic | Fait (voir plus bas) |
| 2. Accueil et lobby 3D | **Fait** : personnage animé (respiration, regard), décor nocturne, éclairage de scène, poussières, caméra cinématique, rotation au doigt/souris ; barre niveau/XP/crédits/cristaux, notifications ; profil réel ; paramètres en 6 onglets, 4 niveaux graphiques |
| Skins de personnage | **Fait** : 10 skins cosmétiques (Shadow, Phoenix, Frost, Cyber, Ghost, Viper, Titan, Spectre, Elite, Dragon), images générées depuis les modèles 3D, aperçu 3D, achat en crédits avec confirmation, équipement, inventaire sauvegardé. Aucun effet sur le gameplay (vérifié par test). |
| 3. Agents (12) | À faire — le modèle de personnage accepte déjà plusieurs apparences |
| 4. Arsenal (100 armes) | À faire |
| 5. Cartes (6 environnements) | À faire |
| 6. HUD et interfaces | Partiel : gains d'XP et passage de niveau animés |
| 7. Boutique, inventaire | À faire — les monnaies existent déjà |
| 8. Optimisation | Continue |
| 9. Tests | 25 tests de logique ; essais automatisés des menus et du duel |

Progression : enregistrée **sur l'appareil** (localStorage) en attendant les
comptes en ligne. Le multijoueur n'existe pas encore : les modes 5v5 sont
affichés verrouillés.

Version de la Phase 1 conservée sur la branche `sauvegarde-v1`.

---

# Phase 1 : duel d'entraînement local

FPS tactique web original (TypeScript + Three.js). Cette version est la
**vertical slice locale** demandée par le master prompt : une carte, collisions,
déplacements, caméra FPS/TPS, tir avec recul, rechargement, un mannequin
d'entraînement, HUD et commandes tactiles. **Pas encore de multijoueur.**

## Lancer le projet

Prérequis : Node.js 20 ou plus.

```bash
npm install
npm run dev        # serveur local, ouvrez l'adresse affichée (http://localhost:5173)
```

`--host` est activé : pour tester sur téléphone, ouvrez l'adresse « Network »
affichée par Vite depuis un appareil du même réseau Wi-Fi.

```bash
npm test           # tests de logique (dégâts, munitions, collisions, rayons)
npm run typecheck  # vérification TypeScript
npm run build      # version de production dans dist/
npm run preview    # sert dist/ localement
```

## Commandes

| PC | Action |
|---|---|
| ZQSD / WASD | Se déplacer (positions physiques : fonctionne en AZERTY et QWERTY) |
| Souris | Viser · clic gauche : tir · clic droit : visée épaulée |
| Maj | Sprint (impossible de tirer en sprintant) |
| Espace | Saut |
| C ou Ctrl gauche | Accroupi (plus précis, pas silencieux) |
| R | Recharger |
| 1, 2, molette, Q | Changer d'arme |
| V | Basculer caméra FPS / TPS |
| Tab | Tableau des scores |
| Échap | Pause |

Mobile : joystick gauche (pousser à fond vers l'avant = sprint), glisser à
droite pour viser, bouton de tir sur lequel on peut aussi glisser pour viser,
second bouton de tir à gauche, visée, saut, accroupi, recharger, arme, caméra,
pause. Taille, opacité, disposition gaucher et second bouton de tir se règlent
dans Paramètres.

## Ce qui fonctionne (Phase 1)

- Carte industrielle « Forge-7 » : sites A et B, mid avec portes, deux longues,
  plateforme surélevée avec escalier sur B, conteneurs et caisses, lignes de vue
  courtes et longues. Géométrie fusionnée par matériau (~10 appels de dessin).
- Collisions joueur/carte (boîtes alignées), glissement le long des murs,
  marches jusqu'à 45 cm, aucun passage à travers les murs même à grande vitesse.
- Déplacements : marche, sprint, saut, accroupi (se relever seulement s'il y a
  la place). Pas de glissade (à ajouter seulement si équilibrée).
- Caméras FPS et TPS (épaule droite, repoussée par les murs).
- Deux armes : fusil d'assaut **VK-7 Faucon** (auto, 600 cpm) et pistolet
  **P9 Vipère** (semi-auto). Motif de recul propre à chaque arme, dispersion
  (mouvement, saut, accroupi, visée, rafale), rechargement, dégâts par zone
  (tête ×4, corps ×1, jambes ×0,75) et atténuation avec la distance.
- Mannequin : statique, mobile (pas chassés) ou **riposte** (il tire, avec un
  temps de réaction). Il change de position après chaque élimination.
  Protection de 2 s à la réapparition.
- HUD : réticule dynamique, santé, munitions, score, minuteur, mini-carte,
  marqueurs de touche, chiffres de dégâts, fil d'éliminations, scores (Tab).
- Menu (Jouer, Arsenal, Paramètres) ; Agents, Boutique, Battle Pass, Amis,
  Profil et les modes multijoueur sont affichés **verrouillés** avec leur phase.
- Paramètres sauvegardés localement : sensibilités, axe inversé, champ de
  vision, qualité (basse/moyenne/haute), volume, options tactiles, compteur
  d'images.
- Sons synthétisés (aucun fichier audio, aucun asset tiers).

## Ce qui n'existe pas encore (volontairement)

- Aucun réseau : pas de serveur, de lobby, ni de 5v5 (Phase 3/4).
- Le mannequin n'est pas un bot : il ne se déplace pas dans la carte.
- Personnages et armes en volumes simples, pas de modèles animés glTF (Phase 2).
- Pas de SMG ni de sniper (Phase 2), pas d'agents ni de capacités (Phase 5).
- Pas de comptes, progression, boutique (Phase 4/5).

## Structure

```
src/
  shared/              Logique pure, sans Three.js — réutilisée par le futur serveur
    math.ts            Vecteurs, rayon/boîte
    constants.ts       Vitesses, gravité, dimensions du joueur
    collision.ts       Déplacement + collisions contre la carte
    weapons.ts         Données des armes (stats, motifs de recul)
    weaponState.ts     Cadence, munitions, rechargement (déterministe)
    damage.ts          Dégâts par zone et distance
    mapData.ts         Carte Forge-7 (boîtes, sites, points d'apparition)
  client/
    game.ts            Boucle de jeu, tirs, caméra, rendu
    player.ts          Contrôleur du joueur (mouvement, recul, dispersion)
    dummy.ts           Mannequin d'entraînement
    input.ts           Clavier/souris (verrouillage du pointeur)
    touch.ts           Commandes tactiles
    hud.ts             Interface en jeu
    ui.ts              Menus, paramètres, pause
    audio.ts           Sons Web Audio
    settings.ts        Paramètres + sauvegarde locale
    styles.css
    render/            world (carte), textures procédurales, viewmodel (arme FPS),
                       character (modèles), effects (traçantes, impacts)
  main.ts
tests/                 48 tests (node:test) : logique partagée, progression, skins, arsenal, économie, serveur (dont un test avec deux clients WebSocket réels)
```

## Choix techniques

- **Three.js plutôt que Babylon.js** : bundle plus léger (important sur mobile),
  contrôle fin du rendu, écosystème glTF/compression mature. Babylon apporte
  physique et outils intégrés, mais ce FPS a besoin d'une physique simple et
  déterministe que l'on partage avec le serveur : on l'écrit nous-mêmes dans
  `src/shared`.
- **WebGL 2** par défaut. WebGPU pourra être ajouté via `WebGPURenderer` quand
  le support Safari iOS sera suffisant.
- **Préparation du serveur autoritaire** : tout ce qui décide d'un résultat
  (collisions, cadence, munitions, dégâts) est dans `src/shared`, sans
  dépendance au navigateur. En Phase 3, `Game.resolveShot` et l'application des
  dégâts passeront côté serveur ; le client n'enverra que ses entrées.
- **Optimisation mobile** : qualité basse par défaut sur écran tactile (pas
  d'ombres, résolution réduite, textures 128 px), géométrie fusionnée, une seule
  lumière directionnelle, effets en pools sans allocation pendant le combat.

## Tester

1. `npm test` doit afficher 48 tests réussis.
2. `npm run dev`, puis : déplacements et collisions contre murs/caisses,
   escalier de la plateforme B, saut, accroupi sous le linteau des portes du mid.
3. Tir au fusil en coup par coup sur le mannequin statique : 3 balles au corps
   ou 1 à la tête éliminent. En rafale, le recul monte puis dérive.
4. `V` pour la TPS, rechargement (`R`), changement d'arme, Tab, Échap.
5. Sur téléphone : joystick, visée au doigt, tir en glissant, réglages tactiles.

Navigateurs cibles à valider : Safari iOS, Chrome Android, Chrome/Firefox/Safari
desktop.

## Prochaine étape : Phase 2 (Combat)

SMG et fusil de précision, modèles animés, sons enregistrés originaux, bots
d'entraînement qui se déplacent dans la carte, équilibrage chiffré.
