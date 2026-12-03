# Le Dard d'Or : identité visuelle, cérémonie et sons

Statut : brainstorm du 3 décembre 2026, validé dans ses grandes lignes par l'animateur. La construction viendra **après** le chantier sur le fonctionnement (création de quiz, génération de thèmes et de questions), à la demande de l'animateur. Une relecture par un « constructeur » aura lieu avant d'écrire le plan.

Maquettes de référence (locales, non versionnées) : `.superpowers/brainstorm/1201-1796325636/content/` (`rouge-or.html`, `rideau-fin.html`, `trophee-3d.html`).

## 1. Intention

L'animateur veut une appli **classe et esthétique**, qui donne le ton dès l'arrivée sur le site, avant même de rejoindre par QR code. Il veut aussi une **remise du Dard d'Or prestigieuse**, dans l'esprit du Ballon d'Or ou des César : un écran impressionnant avec l'équipe gagnante et un trophée, simulé à l'écran en attendant la vraie coupe ou le t-shirt qu'il remettra.

Le ressort comique est le **contraste** : un décor de cérémonie très chic autour de questions absurdes qui font rire.

## 2. Objectifs, non-objectifs, anti-objectifs

- **Objectifs** :
  - une identité unique (couleurs, typographies, effets) sur la télé, les téléphones, la télécommande et l'atelier ;
  - un accueil joueur soigné ;
  - un rideau entre les questions ;
  - une cérémonie de remise pilotée par l'animateur ;
  - des sons sur la télé.
- **Non-objectifs (pour l'instant)** :
  - une scène 3D (prévue plus tard, voir §6) ;
  - des textes humoristiques définitifs, que l'animateur écrira lui-même ;
  - la musique MP3 et Spotify, qui relèvent d'un autre chantier.
- **Anti-objectifs** :
  - une animation qui saccade : l'animateur y est très sensible, la fluidité passe avant la richesse de l'effet ;
  - perdre la lisibilité à 4 m (noms en 48 px minimum, conservé) ;
  - des sons sur les téléphones (cacophonie dans la pièce).

## 3. Décisions de l'animateur

- **Palette rouge velours et or**, ambiance cérémonie. Il l'a préférée au bleu nuit, au noir et champagne et au vert anglais présentés.
- **Rideau de théâtre entre deux éléments du quiz** :
  - mouvement de « l'essai 2 » : un glissement continu en un seul geste, avec une inclinaison douce où le haut avance avant le bas, puis se redresse ;
  - version **très fine** : quand il est ouvert, il ne reste qu'une bande d'environ 3 % de chaque côté ;
  - plis en relief, ombre au bord, **frange dorée en bas** (appréciée).
- **Cérémonie de remise pilotée depuis la télécommande** : chaque appui sur « Suivant » dévoile l'étape suivante.
- **Textes** : tous regroupés dans un seul fichier. L'animateur écrira ses phrases drôles plus tard. En attendant, des textes provisoires sur un ton cérémonie.
- **Approche technique A** : CSS et SVG dans l'appli existante, sans nouvelle dépendance.
- **3D** : le test three.js (trophée en or et marbre, projecteur, paillettes) a plu. Il est repoussé à plus tard, éventuellement sur la seule page de remise.
- **Sons** : oui, sur la télé, avec en plus :
  - un son quand une réponse **gagne la manche** et la clôt ;
  - un petit son drôle après **plus de 3 mauvaises réponses d'affilée**, à régler à l'usage.

## 4. Propositions retenues sans objection (choix Claude)

- **Typographies** : Cinzel pour les titres (capitales gravées), Playfair Display pour les noms (italique élégante), Montserrat pour le texte courant.
- **Palette de travail** : `#2B0710` (fond profond), `#4A0E1C` (bordeaux), `#C9A24B` (or), `#D4A38C` (or rosé), `#F4E6CC` (crème). Les titres sont dorés en dégradé.
- **Couleurs d'équipes** : tons « joyaux », c'est-à-dire rubis `#C2253B`, saphir `#2457C5`, émeraude `#1E8E5A` et topaze `#E0A21B`. Chaque pastille porte un **liseré doré** pour rester visible sur le fond rouge. Ces couleurs remplacent les couleurs par défaut actuelles.
- **Accueil téléphone** : dard doré sous un projecteur, « LE DARD D'OR » gravé, une accroche, un gros bouton doré « Rejoindre ». Le pseudo et l'équipe se choisissent dans le même style.
- **Télé au lancement** : rideau fermé avec le titre. Le clic « Lancer la soirée », qui débloque déjà l'audio, ouvre le rideau sur le salon. Le salon affiche le QR code, le code en or et les équipes présentées comme « les nommés ».
- **Rideau** :
  - il se joue à chaque changement d'élément (question, pause scores, titre) ;
  - **pas** entre les étapes d'une même question : les révélations restent en fondu ;
  - **sur la télé seulement**, les téléphones changent directement ;
  - il reste fermé tant que les images de l'élément suivant ne sont pas chargées.
- **Scores** : un tableau d'honneur par-dessus l'écran, dans le même décor.
- **Télécommande et atelier** : même identité, en version plus sobre et pratique à une main.
- **Trophée** :
  - dard doré sur socle, en SVG ;
  - il pourra être remplacé plus tard par une photo de la vraie coupe ;
  - un emplacement est réservé pour un trophée 3D sur l'écran de remise.
- **Déroulé de la cérémonie** :
  1. le rideau se ferme et le titre « La cérémonie du Dard d'Or » s'affiche ;
  2. le classement se dévoile à l'envers, de la dernière équipe à la deuxième, une équipe par appui ;
  3. le suspense : « Et le Dard d'Or est décerné à… », avec la lumière qui baisse ;
  4. le rideau s'ouvre sur le trophée, le nom de l'équipe en or, ses joueurs et des confettis dorés. En cas d'égalité, toutes les équipes à égalité sont célébrées, comme aujourd'hui.
- **Sons** :

  | Moment | Son |
  |---|---|
  | Rideau | bruissement |
  | Réponse gagnante | fanfare ou carillon, plus applaudissements |
  | Scores | jingle |
  | Remise | roulement de tambour, puis fanfare et applaudissements |
  | Salon | musique d'ambiance douce en boucle, coupée au lancement |

  - Les sons viennent de banques libres de droits (Pixabay, Freesound CC0) et sont validés à l'écoute par l'animateur.
  - La télécommande a un bouton pour couper le son et un réglage du volume.
  - Les téléphones peuvent vibrer quand leur équipe marque.

## 5. Approches considérées

- **A. CSS et SVG dans l'appli actuelle** (retenue) : léger, fluide sur un vieux PC branché à la télé, aucune dépendance. Les maquettes validées sont faites ainsi.
- **B. A, plus une librairie d'animation (Motion)** : plus souple pour les séquences, mais une dépendance et du poids en plus. On pourra l'ajouter si une séquence le demande.
- **C. Scène 3D three.js** : spectaculaire, mais lourde, plus risquée pour la fluidité et longue à construire. Elle est écartée comme base, et pourra servir ponctuellement pour la remise.

## 6. Contraintes et points techniques pour le constructeur

- **Fluidité** :
  - n'animer que `transform` et `opacity` ;
  - pas de `clip-path` animé ni de `filter: drop-shadow` sur un élément animé : les essais en ont montré la saccade ;
  - une seule courbe d'accélération par mouvement : des courbes par segment de keyframes provoquent des à-coups ;
  - le rideau retenu est construit en couches : glissement par `transition`, inclinaison par une animation douce en un seul arc, puis le tissu.
- **Cérémonie pilotée** : elle demande des étapes après la fin de la partie, dans le moteur (« Suivant » en phase de fin) et à l'écran. Il faut définir comment les étapes s'articulent avec la phase `ended` actuelle.
- **Mise en page** : la télé reste à la taille de l'écran, sans défilement (correction récente). Le rideau et les décors ne doivent pas réduire l'espace utile au point de rogner la révélation.
- **Polices** : elles sont chargées par `next/font`, sans appel externe au moment du jeu.
- **Sons** :
  - déclenchés sur la télé à partir des changements d'état du snapshot (manche gagnée, scores, étapes de la cérémonie) ;
  - le compteur de mauvaises réponses d'affilée se calcule côté écran à partir des tentatives publiques, ou se fait fournir par le serveur ; à trancher ;
  - les fichiers vont dans le stockage Supabase, ou dans `public/` si leur licence le permet (CC0).
- **Fichier de textes** : il centralise tous les libellés affichés (télé, téléphones, cérémonie) pour que l'animateur les modifie sans toucher aux composants.

## 7. Laissé au constructeur

- Le détail des écrans de question des autres formats, qui suivent la même identité.
- Le dessin exact du trophée SVG, en s'inspirant des maquettes.
- Le choix précis des sons, à soumettre à l'écoute de l'animateur.
- La répartition du thème : variables Tailwind 4 et composants partagés (pastille d'équipe, bouton doré, titre gravé, décor de scène).
