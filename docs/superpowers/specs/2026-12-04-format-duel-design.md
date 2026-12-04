# Format Duel (oral, validé par l'animateur)

Statut : 4 décembre 2026. L'animateur a demandé de « continuer d'implémenter pour les autres jeux » et m'a délégué les décisions (« je te laisse faire, fais le max et on corrigera ensuite »). La mécanique vient de la conception générale validée (`2026-12-03-ledarddor-design.md`, §9.8). Tout le reste est **choix de Claude**, à corriger après essai.

## 1. Intention

Ce sont les « Duel Caïba » du PPT. Chaque équipe envoie des personnes au tableau, qui sont ses vies. L'animateur lit un mot à épeler ou un calcul, que lui seul voit sur sa télécommande, et juge à voix haute ✅ ou ❌. Une erreur fait perdre une vie. La dernière équipe encore debout gagne.

## 2. Objectifs, non-objectifs

- **Objectifs** : le format de bout en bout (atelier, télé, télécommande, points) avec ses trois variantes :
  - orthographe ;
  - calcul mental ;
  - grille de visages (mémoire).
- **Non-objectifs** :
  - la saisie des réponses sur les téléphones, puisque tout est oral (les téléphones affichent « Regardez l'écran ») ;
  - les sons ;
  - un minuteur par personne.

## 3. Mécanique (spec §9.8)

- **Saisie** :
  - la variante ;
  - le nombre de vies par équipe : 3 par défaut, de 1 à 5 ;
  - les items, selon la variante :
    - **orthographe** : des mots, de 1 à 60 ;
    - **calcul** : des calculs et leur résultat, de 1 à 60 ;
    - **visages** : de 4 à 30 visages, chacun avec une image et un nom ; la durée de mémorisation vaut 30 s par défaut, de 10 à 120 s ;
  - une note privée facultative.
- **Étapes** :
  - **orthographe et calcul** :
    - étape 0 : présentation (variante, cœurs de chaque équipe) ;
    - étape 1 : duel ;
    - étape 2 : résultat ;
  - **visages** :
    - étape 0 : présentation ;
    - étape 1 : la grille est visible, avec un compte à rebours de mémorisation (l'animateur avance quand il veut) ;
    - étape 2 : duel, grille masquée ;
    - étape 3 : résultat, avec la grille complète.
- **Déroulé du duel** :
  - la télécommande montre l'équipe dont c'est le tour et l'item à soumettre (le mot, ou le calcul avec son résultat) ;
  - l'animateur lit l'item à voix haute, puis appuie sur ✅ ou ❌ ;
  - après chaque jugement, l'écran montre la réponse de l'item jugé (le mot, ou « calcul = résultat ») avec ✅ ou ❌ ;
  - sur un ❌, l'équipe perd une vie ;
  - le tour passe à l'équipe suivante encore en vie ;
  - l'item suivant de la liste sert au tour suivant ;
  - une équipe à 0 vie est éliminée et sort du tour de rôle ;
  - quand il ne reste qu'une équipe, elle gagne : la manche se ferme et l'équipe marque le barème de la question.
- **Variante visages** :
  - pendant le duel, la télécommande liste tous les noms. Toucher un nom vaut ✅ pour ce visage, qui est coché. Le bouton ❌ couvre une répétition, un visage absent ou un oubli ;
  - un nom déjà coché ne peut pas être validé une deuxième fois : il est grisé, et l'animateur appuie sur ❌ ;
  - à l'écran, chaque visage validé réapparaît à sa place dans la grille (les autres cases restent masquées).

## 4. Choix de Claude

- **État du duel** : il vit dans l'état de partie, indexé par la clé de manche (l'id de l'élément), ce qui le rend atomique grâce au verrou de version. Il contient :
  - les vies par équipe ;
  - l'index du tour ;
  - l'index du prochain item ;
  - les visages cités ;
  - la pile des jugements, pour pouvoir annuler.
- **Ordre** : comme le Juste Prix, l'équipe qui commence est `(position de la question dans le quiz) mod nombre d'équipes`. Le tour passe ensuite à l'équipe suivante encore en vie.
- **Annuler** : un bouton « Annuler le dernier jugement » sur la télécommande, disponible tant qu'aucune équipe n'a gagné.
- **Items épuisés** (orthographe et calcul) :
  - la télécommande affiche « Plus d'items : passe à l'étape suivante ou corrige les scores à la main » ;
  - les boutons ✅ ❌ sont désactivés ;
  - la manche se ferme sans gagnant quand l'animateur avance.
- **Fermeture définitive** : une fois l'étape de résultat atteinte, le duel ne se rouvre plus, même si l'animateur revient en arrière. C'est la même règle que le Juste Prix.
- **Vie privée** :
  - avant d'être jugé, l'item n'apparaît jamais à l'écran ni dans l'instantané public ;
  - pour les visages, les images et les noms ne sont publics qu'à l'étape de mémorisation, à l'étape de résultat, ou une fois validés pendant le duel.
- **Téléphones** : pas de saisie. Ils gardent l'écran par défaut (« Regardez l'écran »).
- **Résultat** : l'équipe gagnante, ou « Pas de gagnant », avec les cœurs restants de chaque équipe.

## 5. Laissé au constructeur

- La mise en page exacte. Pour la télé : 48 px minimum, sans défilement, une grille de 30 visages au plus.
- La mise en page de la télécommande : gros boutons ✅ ❌ d'au moins 64 px.
- La mise en page du formulaire.
