# Format Classement (« remettre dans l'ordre »)

Statut : 4 décembre 2026. L'animateur est absent ce matin et m'a délégué les décisions (« je t'autorise à prendre les décisions pour avancer et faire les différents jeux »). La mécanique vient de la conception générale validée (`2026-12-03-ledarddor-design.md`, §9.4). Le moteur « réponse par équipe » existe déjà (`2026-12-04-reponses-equipe-comparaison-design.md`). Tout le reste est **choix de Claude**, à corriger au retour de l'animateur.

## 1. Intention

Ce sont les « Oh Ouiiii » (plats par date d'apparition) et « Les Zanilourd » (animaux du plus léger au plus lourd) du PPT. Chaque équipe remet les éléments dans l'ordre sur ses téléphones pendant un compte à rebours. Ensuite, la télé replace les éléments un par un dans le bon ordre, avec leur valeur. Chaque équipe marque 1 point par élément bien placé.

## 2. Objectifs, non-objectifs

- **Objectifs** : le format Classement de bout en bout (atelier, télé, téléphones, télécommande, points), sur le moteur « réponse par équipe » existant.
- **Non-objectifs** :
  - le vrai glisser-déposer tactile (voir §4) ;
  - les sons et le style rouge et or ;
  - un bonus automatique : les bonus restent attribués à la main depuis la télécommande (bouton « +1 bonus » existant).

## 3. Mécanique (spec §9.4)

- **Saisie** :
  - une consigne, par exemple « Du plus ancien au plus récent » ;
  - un sens : valeurs croissantes ou décroissantes ;
  - une unité, facultative ;
  - une durée de vote : 60 s par défaut, entre 10 et 180 s ;
  - de 4 à 10 éléments, chacun avec un nom, une image, une valeur numérique, une **source obligatoire** (lien) et une anecdote facultative ;
  - une note privée facultative (pour les références bonus attendues).
- **Étapes** : n + 3 au total, avec n éléments.
  - **Étape 0** : la consigne et les éléments mélangés, sans valeurs. Pas encore de vote, l'animateur lit la consigne.
  - **Étape 1** : la manche est ouverte. Le compte à rebours tourne, et les pastilles des équipes qui ont répondu s'affichent (sans leur ordre).
  - **Étapes 2 à n + 1** : la manche est fermée et les points sont attribués à l'étape 2. À l'étape 1 + k, les k premiers rangs du bon ordre sont révélés (image, nom, valeur). Les rangs suivants restent masqués.
  - **Étape n + 2** : le résultat de chaque équipe, « x / n bien placés ».
- **Téléphone** :
  - la liste des éléments, dans l'ordre actuel de l'équipe ;
  - des boutons ▲ ▼ pour déplacer un élément ;
  - chaque membre de l'équipe voit le même classement partagé et peut le modifier ;
  - celui qui est en place à la fin du temps compte.
- **Points** :
  - 1 point par élément bien placé, multiplié par le barème de la question (1 par défaut) ;
  - un élément est bien placé si sa valeur est égale à celle du bon élément à ce rang, ce qui règle les égalités ;
  - une équipe qui n'a rien envoyé marque 0.
- **Télécommande** : le bon ordre avec les valeurs, puis la note et les sources, en privé.

## 4. Choix de Claude

- **Identifiants** :
  - chaque élément reçoit à la création un identifiant court et aléatoire (`id`, 6 caractères) ;
  - les éléments sont mélangés sur la télé et les téléphones en les triant par `id`. L'ordre est stable d'un écran à l'autre et ne trahit rien ;
  - la réponse d'une équipe est la liste des `id` séparés par des virgules (moins de 80 caractères pour 10 éléments, sous la limite de 200 de `/answer`).
- **Le bon ordre** se calcule à partir des valeurs et du sens, et non de l'ordre de saisie. L'animateur peut saisir dans n'importe quel ordre.
- **▲ ▼ plutôt que glisser-déposer** :
  - le glisser-déposer HTML5 ne marche pas au doigt ;
  - une bibliothèque tactile serait une nouvelle dépendance ;
  - les flèches marchent sur tous les téléphones et suffisent pour 10 éléments au plus ;
  - le glisser-déposer pourra venir plus tard.
- **Envoi** :
  - chaque déplacement envoie l'ordre complet, regroupé après 400 ms sans action ;
  - le téléphone affiche son ordre local pendant l'envoi, puis suit `myTeamAnswer` (même règle que le « pending » de la Comparaison) ;
  - avant le premier envoi de l'équipe, l'ordre de départ est l'ordre mélangé.
- **Images** : la même zone d'image et la même recherche Wikimedia que la Comparaison.

## 5. Laissé au constructeur

- La mise en page exacte de la télé, avec ses contraintes : 48 px minimum, sans défilement, 10 éléments affichables (par exemple 2 colonnes de 5 avec vignettes).
- La mise en page du formulaire.
