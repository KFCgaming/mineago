# MINEAGO

Jeu multijoueur WebXR d'exploration minière, jouable sur PC, sur mobile et en VR.

## Jouer sur PC

1. Installe [Node.js](https://nodejs.org) si ce n'est pas déjà fait.
2. Double-clique sur `LANCER-MINEAGO.bat`.
3. Le jeu s'ouvre à l'adresse `http://localhost:5173`. Garde la fenêtre noire ouverte : elle contient aussi le serveur multijoueur.

Pour essayer à deux sur le même PC, ouvre un second onglet à l'adresse `http://localhost:5173/?compte=2`.

## Jouer en réseau et sur Meta Quest

1. Connecte tous les appareils au même Wi-Fi.
2. Double-clique sur `JOUER-EN-RESEAU.bat`.
3. Sur chaque appareil, ouvre l'adresse `https://192.168...` de la ligne « Network ».
4. Accepte l'avertissement de sécurité (« Avancé », puis « Continuer ») : le certificat est un certificat de test.
5. Si la page ne s'ouvre pas, autorise Node.js dans le pare-feu Windows pour les réseaux privés.

## Jouer sur téléphone ou tablette

Suis les mêmes étapes que pour le Quest : le jeu reconnaît le mobile et affiche un joystick, des boutons et des graphismes légers.

Le jeu peut aussi s'installer comme une application (bouton « Installer l'application » sur l'accueil), et s'ouvrir ensuite sans connexion en solo. Cela demande un **vrai hébergement HTTPS** : avec `JOUER-EN-RESEAU.bat`, on peut jouer mais pas installer. Sur iPhone, l'installation passe par le menu Partager de Safari, « Sur l'écran d'accueil ».

## Mettre le jeu sur internet

Tes fichiers restent sur ton PC. `PUBLIER.bat` les envoie sur GitHub, et Render met le jeu à jour tout seul. Les comptes des joueurs sont dans une base Neon : ils ne sont pas touchés par les mises à jour.

### La première fois

1. **GitHub** : sur [github.com/new](https://github.com/new), crée un dépôt **privé** et **vide** nommé `mineago` (sans README). Copie son adresse `https://github.com/.../mineago.git`.
2. Double-clique sur `PUBLIER.bat` et colle cette adresse.
3. **Neon** : sur [neon.com](https://neon.com), crée un projet gratuit, région Francfort. Clique sur « Connect » et copie l'adresse qui commence par `postgresql://`.
4. **Render** : sur [render.com](https://render.com), connecte-toi avec GitHub, puis « New », « Blueprint », et choisis le dépôt `mineago`.
5. Render demande deux valeurs : `DATABASE_URL` (l'adresse Neon) et `MINEAGO_CODE_CREATEUR` (un code secret que tu inventes, 10 caractères au minimum).

Ne mets jamais ces deux valeurs dans un fichier du projet.

### Ensuite

Modifie le jeu, essaie-le avec `LANCER-MINEAGO.bat`, puis double-clique sur `PUBLIER.bat`. Publie plutôt quand personne ne joue : le serveur redémarre.

### Limites de la formule gratuite

- Sans joueur pendant 15 minutes, le serveur s'endort. Le premier à revenir attend jusqu'à une minute.
- 5 Go de données envoyées par mois : assez pour jouer entre amis, pas pour un grand public.
- Render déconseille cette formule pour un vrai lancement et peut redémarrer le serveur à tout moment.

### Autres variables

`PORT` (8080 par défaut). Sans `DATABASE_URL`, les comptes sont dans le dossier `MINEAGO_DONNEES`. `MINEAGO_PROXY` est le nombre de relais entre internet et le jeu, nécessaire au bannissement par IP (2 sur Render). Laisse-la vide si le serveur est relié directement à internet : sinon un tricheur pourrait inventer son adresse.

## Devenir créateur

1. Lance le jeu : le code créateur s'affiche dans la fenêtre noire. Il est aussi dans `server/donnees/code-createur.txt`.
2. Dans le jeu, ouvre la pause (P ou Échap, X en VR), onglet Partie, « Entrer un code staff ».

Ne donne ce code à personne et ne publie jamais le dossier `server/donnees`. Un créateur nomme ensuite les modérateurs depuis l'onglet Joueurs.
Le niveau exigé par une mine s'applique aussi au staff ; un créateur peut changer son niveau dans la Staff Room.

## Outils du staff

- Pause, onglet **Admin** : lieux, outils, compte, thème de la vallée et joueurs bannis (selon le rôle). L'onglet Joueurs sert à téléporter, réduire au silence, expulser ou bannir.
- **Bâton feuillu** (modérateurs) : touche T, vise un joueur proche, clic : il est expulsé et peut revenir.
- **Sceptre** (créateurs) : même geste, mais le joueur est banni définitivement. On le débannit dans Admin, « Bannis ».
- **Thèmes** : classique toute l'année, Noël en décembre, Halloween en octobre. Le serveur vérifie la date et revient seul au thème classique.

## Se déplacer dans la vallée

| Moyen | PC | VR |
|---|---|---|
| Quad personnel | F | Clic du stick gauche |
| Train, téléphérique, wagon | E pour monter et descendre | Grip pour monter, A pour descendre |

Cinq comptoirs, dont plusieurs loin du chalet, permettent de recycler et d'acheter sur place.

## Carte, habitants et modes de jeu

Tout s'ouvre depuis le menu pause (P ou Échap, bouton Menu sur mobile, X en VR).

- **Carte** : choisis un lieu, puis « S'y téléporter ». Une téléportation toutes les 8 secondes, jamais pendant une manche.
- **Quêtes** : 18 habitants, 15 quêtes. Un « ! » signale une quête, un « ? » un habitant qui t'attend, une colonne de lumière l'objectif. Pour parler : E sur PC, bouton doré sur mobile, gâchette ou contact en VR.
- **Mode Monstre** : un joueur chasse les autres, chaque joueur attrapé rejoint son camp. Huit formes, débloquées par niveau. L'arène change à chaque manche (quatre lieux, limite en rouge). Des robots complètent la manche.
- **Sandbox** : jusqu'à 8 robots, heure au choix, vol et objets. L'hôte du salon règle les robots et l'heure.
- **Réglages** : champ de vision (PC et mobile), main principale, déplacement en VR avec les bras ou au joystick, assis ou debout sur place.

## Commandes utiles

| Commande | Effet |
|---|---|
| `npm run dev` | Jeu et serveur sur ce PC |
| `npm run quest` | Jeu et serveur en HTTPS pour le réseau local |
| `npm test` | Vérifie les mines, la carte, le serveur, les quêtes, les modes, puis le jeu sur PC et avec un Quest émulé |
| `node outils/tester-nouveautes.mjs` | Teste le menu en véhicule, la carte, les quêtes, les réglages et les modes |
| `node outils/tester-mobile.mjs` | Teste la version mobile et l'application installable (après `npm run build`) |
| `node outils/inspecter-carte.mjs` | Cherche les incohérences de la carte |
| `node outils/tester-base.mjs` | Teste la sauvegarde des comptes dans une base de données |
| `npm run build` puis `npm start` | Version à mettre en ligne |
| `node outils/tester.mjs --vallee` | Teste seulement la vallée et les transports |
| `node outils/tester.mjs --niveaux` | Compare les trois niveaux de graphismes |
| `node outils/tester-production.mjs` | Vérifie la version à mettre en ligne |

## Organisation

| Dossier | Contenu |
|---|---|
| `shared` | Règles communes au jeu et au serveur : vallée, mines, accès, wagons, thèmes, économie |
| `server` | Serveur : comptes, salons, vérifications, modération |
| `client/src/core` | Rendu, collisions, paramètres |
| `client/src/player` | Personnage, commandes PC, locomotion VR, nage |
| `client/src/world` | Relief, mines, eau, ciel, jour et nuit, bâtiments, portes à laser |
| `client/src/game` | Minage, wagons, trains, quad, bâtons, outils du staff, boutique, forge, recycleur, profil |
| `client/src/net` | Connexion, autres joueurs, voix |
| `client/src/ui` | Menu pause 3D, panneaux, saisie de texte, messages |
| `outils` | Tests automatiques, captures dans `outils/captures` |

## Comptes et sauvegarde

Chaque navigateur reçoit un compte invité, sans inscription ni mot de passe. Effacer les données du navigateur fait perdre ce compte.
Bannir un joueur bloque aussi sa connexion internet (adresse IP, gardée sous forme chiffrée illisible) : tous les joueurs de la même box sont bloqués, sauf le staff. Débannir le joueur la libère.
Sur ton PC, la progression est dans `server/donnees/joueurs.json` ; sur internet, dans la base Neon. Les deux sont séparées. Sans serveur, le jeu passe en solo avec une sauvegarde séparée.

Le jeu n'utilise pas le modèle de `Gorilla_IK_Rig-main` : c'est le personnage officiel de Gorilla Tag, qui n'est pas libre de droits. Le personnage de MINEAGO est original.
