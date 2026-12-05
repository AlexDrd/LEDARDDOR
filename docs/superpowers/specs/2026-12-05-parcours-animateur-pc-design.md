# Parcours animateur : PC sur la télé, téléphone en télécommande

Statut : 5 décembre 2026, validé par l'animateur (« si oui go »). Le Cast (Chromecast, Shield) viendra dans un second temps et se branchera sur ce parcours.

## Intention

L'animateur ne veut pas gérer d'adresses (`/animer`, `/ecran`…). Sur le PC branché à la télé, il choisit le quiz devant tout le monde. Ensuite, les joueurs rejoignent facilement, et il prend facilement le contrôle avec son téléphone (Android).

## Déroulé

1. **Sur le PC**, l'accueil propose « Animer ». On se connecte au besoin, puis on choisit « Nouvelle partie sur cet écran » : le quiz et les équipes (formulaire existant). La télé affiche le salon.
2. **Le salon** montre :
   - le grand QR des joueurs (inchangé) ;
   - un petit QR « Animateur » qui ouvre la télécommande de cette partie.
3. **Sur le téléphone**, deux façons de prendre le contrôle :
   - scanner le QR « Animateur » ;
   - ou : accueil → « Animer » → « Prendre le contrôle » sur la partie en cours (en tête de liste, en grand).
4. **La connexion** (lien magique) ramène à la page demandée au départ : la télécommande de la partie ou `/ecran`, et non plus toujours `/animer`. Une fois connecté, le téléphone le reste.
5. **Sur la télécommande**, « Lancer », puis ◀ ▶ pilotent la télé (existant).

## Approches

- **A (écartée)** : choisir le quiz et les équipes sur le téléphone, et les montrer en direct sur la télé avec un code d'appairage. L'animateur veut choisir sur le PC : c'est plus lourd pour rien.
- **B (retenue)** : le PC crée la partie (existant), et le téléphone prend le contrôle par un QR ou par le hub « Animer ». Le moteur de jeu ne change pas.

## Choix de Claude

- **Pourquoi le QR animateur n'est pas un passe-droit** : il est visible de tous, donc il exige la connexion animateur. Un joueur qui le scanne tombe sur la page de connexion, sans effet.
- **Destination après connexion** : elle est gardée dans un cookie court (1 h, `httpOnly`) posé à la demande du lien. On n'utilise pas un paramètre de l'URL de rappel, qui devrait figurer dans la liste blanche Supabase. On n'accepte qu'un chemin interne (`/…`, ni `//`, ni `\`) : pas de redirection ouverte. Par défaut : `/animer`.
- **Le hub `/animer`** affiche :
  - « Nouvelle partie sur cet écran » ;
  - la partie la plus récente en grand, avec « Prendre le contrôle » ;
  - les autres parties en petit.
- **L'accueil** propose « Rejoindre une partie » et « Animer ».

## Laissé au constructeur

La mise en page exacte du petit QR. Il ne doit ni réduire la place des noms d'équipes, ni concurrencer le QR des joueurs.
