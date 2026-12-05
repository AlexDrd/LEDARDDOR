# Équipes formées par l'animateur

Statut : 5 décembre 2026, demandé par l'animateur. Il a ajouté une règle : on ne rejoint plus une fois la partie lancée.

## Intention

Les joueurs entrent seulement leur pseudo. L'animateur voit le nombre de personnes qui rejoignent et place chacun dans une équipe depuis sa télécommande. À la télé, les équipes sont à gauche et à droite, et les joueurs sans équipe au milieu, en gris. Une personne placée quitte le milieu pour sa colonne.

## Règles

- **Rejoindre** : seulement au salon. Après le lancement, un nouveau joueur reçoit « La partie a déjà commencé » (HTTP 409). Un joueur déjà inscrit (même jeton, après un rechargement) retrouve sa place.
- **Arrivée** : le joueur arrive sans équipe (`players.team_id` nul). Son téléphone affiche « L'animateur va te placer dans une équipe… ».
- **Placement** (`assignPlayer`) : au salon, l'animateur peut placer, déplacer ou retirer un joueur.
- **Répartition** (`autoAssign`) : « Répartir au hasard » place les joueurs restants dans un ordre mélangé. Chacun va dans l'équipe la moins nombreuse.
- **Lancement** : la télécommande demande confirmation s'il reste des joueurs sans équipe, puis le serveur les répartit au hasard.
- **En jeu** :
  - on ne déplace personne (choix de Claude : les réponses d'équipe en cours resteraient à l'ancienne équipe) ;
  - on ne peut que placer un joueur resté sans équipe, cas limite d'une arrivée pendant le lancement ;
  - un joueur sans équipe ne peut pas répondre.
- **Les joueurs ne choisissent plus leur équipe** : le bouton « Changer d'équipe » est retiré.

## Télé (salon)

- **Gauche et droite** : les équipes. À 3 ou 4 équipes, elles se partagent les deux côtés, empilées.
- **Milieu** : « Sans équipe », avec le nombre de joueurs sans équipe et le nombre total de connectés. Les pseudos sont en gris, sur 2 colonnes.
- **Taille** : les noms gardent 48 px, et « +N » s'affiche au-delà de la place disponible.

## Télécommande (salon)

- **Liste des joueurs** : un bouton par équipe sous chaque pseudo, à la couleur de l'équipe (pleine pour l'équipe actuelle), et « Retirer ».
- **Bouton** : « Répartir au hasard ».

## Données

Migration `20261205000000_players_team_nullable.sql` : `players.team_id` devient facultatif. Elle reste compatible avec la version précédente du code.
