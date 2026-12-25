# Suivi du développement de MINEAGO

Dernière mise à jour : 25 décembre 2026

## État des étapes

| Étape | État |
|---|---|
| 1. Architecture | Fait : client, serveur et règles communes |
| 2. Prototype jouable | Fait, PC et VR |
| 3. Vallée | Fait : 488 x 741 m, fleuve, cascades, village, comptoirs, transports, thèmes, jour et nuit |
| 4. Système minier | Fait : sept mines différentes, wagons, eau, lave |
| 5. Progression | Fait côté serveur. Comptes invités, choix définitif : rien à taper en VR |
| 6. Multijoueur | Fait : serveurs publics, salons privés, codes, amis, tchat écrit et vocal, reconnexion |
| 7. Modes monstre et sandbox | Première version jouable, à équilibrer avec de vrais joueurs |
| 8. Administration | Fait : téléporter, réduire au silence, expulser, bannir, rôles, niveaux, monnaie, bâtons, onglet Admin |
| 9. Optimisation | À mesurer sur un vrai Quest |
| 10. Mobile et application installable | Fait, testé avec un téléphone émulé seulement |
| 11. Habitants, quêtes, carte | Fait : 18 habitants, 15 quêtes, 34 lieux |

## Limites connues

- Performances sur Quest non mesurées. Au niveau Casque, le village demande environ 520 000 triangles et 400 appels de rendu sur PC : c'est beaucoup pour un Quest 2, à alléger si le jeu saccade.
- Les trains et téléphériques suivent l'heure du serveur ; le quad se conduit seul, sans passager.
- Les objets libres (boules de neige, caisses, ballons) ne sont pas synchronisés entre joueurs.
- Mobile : jamais essayé sur un vrai téléphone ni sur iPhone.
- Robots : ils contournent bâtiments et arbres, pas les petits objets (caisses, rochers, clôtures), et n'entrent ni dans les bâtiments ni dans les mines.
- Mode Monstre : le relief, les murs des bâtiments et les troncs arrêtent les coups, pas les petits objets ni les rochers posés. Capture à la main testée en VR émulée seulement.
- La voix passe directement entre joueurs. Certains réseaux stricts la bloquent : il faudra alors un serveur relais (TURN).
- Un compte invité se perd si les données du navigateur sont effacées.
- Le bannissement par IP bloque toute la box du joueur, et se contourne en changeant de connexion (4G, VPN). Il ne s'applique pas aux adresses locales.
- Le vol des créateurs et la position sont contrôlés par limite de vitesse et par zone, pas par une simulation complète.
- Le minage avec les manettes, la nage et le clavier 3D en VR ne sont pas couverts par le test automatique.
- Les tests contrôlent la luminosité et le fonctionnement, pas la beauté des images.

## Choix par défaut, à confirmer

- Le niveau d'une mine s'applique à tous, créateurs compris. Exception : un membre du staff qui se téléporte vers un joueur.
- Tomber dans la lave renvoie à l'entrée de la mine, sans rien perdre.
- 12 joueurs par serveur, tchat entendu à 22 m, voix à 26 m.
- Prix d'un niveau : `30 000 × 1,03^(niveau − 1)`. Autres prix dans `shared/economy.js`.
- Les cristaux repoussent après 75 secondes.

## Journal

- **25/12/2026 (4)** : préparation de la mise en ligne gratuite (GitHub, Render, Neon) : comptes en base de données, `PUBLIER.bat`, jeu compressé, positions envoyées seulement aux joueurs proches, message quand une mise à jour est publiée. Pas encore essayé sur Render.
- **25/12/2026 (3)** : les habitants restent immobiles devant leur maison ou leur lieu.
- **25/12/2026 (2)** : mode Monstre avec quatre arènes, limite visible, compteur de captures, plus de capture à travers les murs ; robots qui contournent les arbres ; porte rouverte par sécurité annoncée à tous ; Staff Room plus claire la nuit.
- **25/12/2026** : menu pause réparé dans les véhicules, 74 incohérences de carte corrigées, boulangerie, habitants et quêtes, carte avec téléportation, modes Monstre et Sandbox, champ de vision, main principale, déplacement VR au joystick, bannissement par IP.
- **24/12/2026 (6)** : version mobile et application installable qui s'ouvre sans connexion.
- **24/12/2026 (5)** : nouvelle vallée d'après le croquis, entrées de mines différentes, 6 777 arbres, fleuve et cascades, trains, téléphériques, quad, comptoirs, bord de carte, thèmes classique, Noël et Halloween, bâtons utilisables, onglet Admin, mains stables sur PC, graphismes plus détaillés.
- **24/12/2026 (4)** : multijoueur, sept nouvelles mines, wagons, eau et lave, lasers, jour et nuit, menu pause 3D, nouveau personnage.
- **24/12/2026 (3)** : relief continu, minage, boutique, forge, recycleur, Staff Room.
- **24/12/2026 (2)** : matières, ciel, ombres, réglage de la taille et des bras en VR.
- **24/12/2026 (1)** : blocage au chargement réparé, projet réparti en modules.

Fichiers qui peuvent être supprimés : `prototype-etape-1.html`, `Gorilla_IK_Rig-main` et son zip, `outils/decouper.mjs`, `outils/migrer.mjs`, `outils/migrer2.mjs`, `outils/diagnostic.mjs`, `outils/diagnostic-tmp.mjs`.
