# Format Juste Prix (tour par tour)

Statut : 4 décembre 2026. L'animateur a demandé de « continuer d'implémenter pour les autres jeux » et m'a délégué les décisions (« je te laisse faire, fais le max et on corrigera ensuite »). La mécanique vient de la conception générale validée (`2026-12-03-ledarddor-design.md`, §9.6). Tout le reste est **choix de Claude**, à corriger après essai.

## 1. Intention

C'est le Juste Prix du PPT. L'écran montre 1 à 6 objets, et il faut trouver **le total de leurs prix**, à l'euro près. Les équipes proposent chacune leur tour. L'écran répond « C'est plus ! » ou « C'est moins ! », jusqu'à ce qu'une équipe trouve.

## 2. Objectifs, non-objectifs

- **Objectifs** : le format de bout en bout (atelier, télé, téléphones, télécommande, points), avec un nouveau moteur « tour par tour » générique, réutilisable par d'autres formats.
- **Non-objectifs** :
  - les sons ;
  - un pas automatique entre les étapes de révélation (l'animateur avance à la main, comme partout) ;
  - une limite au nombre de propositions.

## 3. Mécanique (spec §9.6)

- **Saisie** :
  - de 1 à 6 objets, chacun avec un nom, une description facultative, une image et un prix en euros entiers ;
  - une durée par tour : 60 s par défaut, entre 10 et 180 s ;
  - une source facultative (lien) et une note privée facultative.
- **Cible** : le total des prix.
- **Étapes** : n + 3 au total, avec n objets.
  - **Étape 0** : les objets, sans prix. L'animateur les présente.
  - **Étape 1** : la manche tour par tour est ouverte.
  - **Étapes 2 à n + 1** : les prix apparaissent un par un, dans l'ordre de saisie.
  - **Étape n + 2** : le total, et l'équipe gagnante s'il y en a une.
- **Tour par tour** :
  - une seule équipe peut proposer à la fois, pendant la durée d'un tour ;
  - n'importe quel membre de cette équipe peut envoyer le prix, et son envoi vaut pour toute l'équipe ;
  - le téléphone demande une confirmation avant l'envoi ;
  - une proposition fausse passe la main à l'équipe suivante, avec un nouveau compte à rebours ;
  - un temps écoulé fait passer le tour ;
  - la manche se ferme dès qu'une proposition est exacte.
- **Points** : l'équipe qui trouve le prix exact marque le barème de la question (1 par défaut).
- Si personne ne trouve, l'animateur passe à l'étape suivante : la manche se ferme sans gagnant.

## 4. Choix de Claude

- **Moteur tour par tour générique** :
  - une définition de format peut déclarer `turns` (étape d'ouverture, étape de révélation, durée, lecture d'une proposition, verdict « plus », « moins » ou « exact ») ;
  - l'état de la partie retient le numéro du tour et l'échéance, ainsi que l'historique des propositions de chaque manche (dans l'état, donc atomique grâce au verrou de version existant) ;
  - deux membres d'une même équipe qui envoient en même temps ne donnent qu'une seule proposition.
- **Ordre des équipes** :
  - au tour n de la question placée en position i du quiz, c'est l'équipe `(i + n) mod nombre d'équipes`, dans l'ordre des équipes ;
  - le premier tour change donc d'une question à l'autre.
- **Temps écoulé** : le serveur n'a pas d'horloge qui tourne toute seule.
  - L'écran télé et la télécommande demandent au serveur de « passer le tour » quand leur compte à rebours arrive à zéro (`POST /api/games/[code]/tick`).
  - Le serveur ne le fait que si l'échéance est vraiment dépassée, selon sa propre horloge.
  - Une proposition qui arrive après l'échéance est refusée (« Temps écoulé ») et fait passer le tour.
- **Télécommande** :
  - le total et le prix de chaque objet, en privé ;
  - un bouton « Passer le tour » ;
  - l'historique des propositions.
- **Téléphone** :
  - si c'est le tour de mon équipe : un champ numérique, « Proposer », puis « Confirmer 1 234 € ? » ou « Modifier » ;
  - sinon : « Au tour de l'équipe X » ;
  - dans les deux cas : le compte à rebours et l'historique.
- **Affichage des prix** : nombres français (`formatDisplayNumber`) suivis de « € ».
- **Bornes** :
  - prix de 0 à 10 000 000 € par objet ;
  - proposition de 0 à 999 999 999 ;
  - un texte qui n'est pas un entier positif est refusé (« Prix invalide »).

## 5. Laissé au constructeur

- La mise en page exacte, avec ces contraintes pour la télé : 48 px minimum, sans défilement, 6 objets affichables, la dernière réponse « C'est plus ! » ou « C'est moins ! » en très grand.
- La mise en page du formulaire, calquée sur Comparaison et Classement.
