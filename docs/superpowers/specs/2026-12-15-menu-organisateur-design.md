# Menu organisateur et page « Ma soirée » — design (15/12/2026)

## Intention

L'organisateur (seul compte animateur) doit pouvoir faire toute sa soirée sans connaître une adresse : préparer ses questions et ses quiz, lancer une soirée, l'afficher sur une télé, la piloter, inviter. Il le fait surtout depuis son téléphone (Galaxy S23, Chrome), parfois depuis le PC branché à la télé. Aujourd'hui les pages organisateur ne se relient presque pas, et créer une soirée depuis le téléphone l'envoie sur l'écran télé au lieu de la télécommande.

## Objectifs

- Un **menu ☰** identique sur toutes les pages organisateur, qui mène partout en un ou deux touchers.
- `/animer` devient **« Ma soirée »** : le tableau de bord de départ.
- Créer une soirée mène **à la télécommande**, avec une option pour l'afficher ici (PC de la télé).

## Non-objectifs (plus tard)

- Diffuser sur la télé depuis le téléphone (Chromecast, lien d'écran) : chantier séparé.
- Icône d'appli sur l'écran d'accueil (manifeste PWA).
- QR code de la soirée sur l'accueil (plan séparé, en attente).
- Déconnexion (n'existe pas aujourd'hui).

## Anti-objectifs

- Un menu ou un lien organisateur visible par les invités : jamais sur `/`, `/ecran/[code]`, `/jouer/**`, `/connexion`.
- Gêner la télécommande pendant une partie : ses barres du haut (équipes) et du bas (Précédent / Suivant) restent intactes ; le ☰ se loge dans l'en-tête existant.

## Approches considérées

- **A. Menu ☰ partout + page « Ma soirée » (retenue par le propriétaire)** : s'adapte à toutes les pages, ne touche pas aux contrôles de la télécommande ; un toucher de plus pour ouvrir le menu.
- B. Barre d'onglets en bas : plus « appli », mais s'empile avec Précédent / Suivant sur la télécommande, donc cachée là où elle servirait le plus.
- C. Tout dans la télécommande (onglets) : inutile hors soirée (préparation des quiz).

## Ce qui est décidé

### Le menu ☰

Panneau qui s'ouvre sur le côté (pleine hauteur sur téléphone), fermé par ✕, par un toucher hors du panneau ou après un choix. Contenu, dans cet ordre :

1. **🎬 Ma soirée** → `/animer`. Si une soirée est ouverte (la plus récente non terminée), dessous : son **code** et sa phase (Salon / En cours), puis **Télécommande** → `/animer/CODE`, **Écran télé ↗** → `/ecran/CODE` (nouvel onglet), **Inviter 📤** (même action que le bouton « Inviter un joueur »). Les autres soirées ouvertes : une ligne chacune (code → `/animer/CODE`).
2. **▶ Nouvelle soirée** → `/ecran`.
3. **✎ Atelier** → `/atelier` (thèmes et quiz).
4. **⚙ Mon compte** → `/atelier/mot-de-passe`.

La page courante est mise en évidence. Les soirées ouvertes viennent de `GET /api/host/games` (existant), lu à l'ouverture du menu.

Choix de l'implémenteur (relecture du design) :
- Sur une télécommande `/animer/CODE`, la soirée détaillée en tête du menu est **celle de la page**, même si une autre est plus récente ; ailleurs, la plus récente.
- Si la liste des soirées ne se charge pas (réseau), le menu s'affiche quand même, sans la partie soirée, avec un court message « Soirées indisponibles ».
- Le panneau s'ouvre depuis la gauche.

Le menu est présent sur : `/animer`, `/animer/[code]` (dans l'en-tête, à gauche du singe), `/animer/[code]/simulateur`, `/ecran` (création), toutes les pages `/atelier/**` (via l'en-tête commun `AtelierShell`).

### « Ma soirée » (`/animer`)

```
☰  LE DARD D'OR · Ma soirée
┌ SOIRÉE EN COURS · PFYQ · Salon ┐
│ [ Piloter ]                    │
│ [ 📺 Écran télé ↗ ] [ 📤 Inviter ] │
│ Fermer cette soirée            │
└────────────────────────────────┘
Autres soirées ouvertes : ABCD (En cours) …
[ ▶ Nouvelle soirée ]
[ ✎ Atelier ]
(invitation mot de passe, comme aujourd'hui)
```

Sans soirée ouverte : « Aucune soirée en cours » puis les deux gros boutons. Le texte d'aide actuel disparaît (le menu et les boutons parlent d'eux-mêmes). « Nouvelle partie sur cet écran » devient « Nouvelle soirée ».

### Créer une soirée (`/ecran`)

Deux boutons en bas du formulaire :
- **« Lancer et piloter »** (principal) → `/animer/CODE` (télécommande).
- **« Lancer et afficher l'écran ici »** (secondaire, pour le PC de la télé) → `/ecran/CODE`, comme aujourd'hui.

### Invitation (choix de l'implémenteur, validable par le propriétaire)

Le message partagé par « Inviter » contient les deux liens : « Regarde l'écran : …/ecran/CODE » et « Joue ici : …/jouer/CODE » (utile à un invité à distance, sans gêner les autres).

## Laissé au constructeur

- Composant client unique pour le menu, partagé par toutes les pages ; l'action « Inviter » factorisée avec `InviteButton`.
- Les pages serveur gardent `connection()` + `Suspense` (Next.js 16, `cacheComponents`) ; le menu étant client et chargeant ses données à l'ouverture, il ne change rien au rendu serveur.
- Fermer le menu à la navigation (les pages restent montées sous `<Activity>` : ne pas laisser un menu ouvert sur une page cachée).
- Accessibilité : bouton ☰ avec libellé « Menu organisateur », panneau en `dialog`, focus renvoyé au bouton à la fermeture, Échap ferme.
