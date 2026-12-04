# Réponses par équipe et format Comparaison

Statut : 4 décembre 2026. L'animateur est absent ce matin et m'a délégué les décisions (« je t'autorise à prendre les décisions pour avancer et faire les différents jeux »). La mécanique vient de la conception générale validée (`2026-12-03-ledarddor-design.md`, §9.5, §9.4 et §11). Tout le reste est **choix de Claude**, à corriger au retour de l'animateur.

## 1. Intention

Le moteur ne connaît aujourd'hui qu'un type de manche, la **rapidité** : la première bonne réponse gagne. La Comparaison (« La taille ça compte ? ») et le Classement (« remettre dans l'ordre ») fonctionnent autrement :
- **chaque équipe** donne **sa** réponse pendant un compte à rebours ;
- c'est la dernière réponse envoyée par l'équipe qui compte ;
- chaque équipe marque selon sa propre réponse.

Ce chantier ajoute ce second type de manche, **réponse par équipe**, puis l'utilise pour la Comparaison. Le Classement le réutilisera ensuite, avec un ordre d'éléments au lieu d'un choix A/B.

## 2. Objectifs, non-objectifs

- **Objectifs** :
  - le type de manche « réponse par équipe », avec compte à rebours fixé par le serveur ;
  - le format **Comparaison** de bout en bout : atelier, télé, téléphones, télécommande et points.
- **Non-objectifs** :
  - le Classement (chantier suivant, sur la même mécanique) ;
  - prolonger ou mettre en pause le compte à rebours depuis la télécommande (plus tard) ;
  - les sons et le style rouge et or.

## 3. Mécanique Comparaison (spec §9.5)

- **Saisie** :
  - une consigne, par exemple « Lequel est le plus grand ? » ;
  - un sens : le plus grand ou le plus petit gagne ;
  - une unité ;
  - une durée de vote : 20 s par défaut, entre 5 et 120 s ;
  - de 1 à 10 paires. Chaque élément a un nom, une image, une valeur numérique et une source (lien) ;
  - une note privée facultative.
- **Étapes** : 1 + 2 × (nombre de paires).
  - **Étape 0** : la consigne en grand.
  - **Pour la paire i**, à l'étape 1 + 2i : les deux éléments A et B (image et nom), le compte à rebours, et les pastilles des équipes **qui ont choisi**, sans dire quoi. La manche de la paire i est **ouverte**.
  - **Pour la paire i**, à l'étape 2 + 2i : les valeurs et l'unité, l'élément gagnant mis en avant, et sous chaque élément les équipes qui l'ont choisi, avec ✓ ou ✗. La manche est **fermée** et les points sont attribués.
- **Téléphone** :
  - deux gros boutons A et B, avec le nom de chaque élément ;
  - le choix actuel de l'équipe est mis en évidence, et chaque membre de l'équipe le voit ;
  - on peut changer d'avis jusqu'à la fin du temps.
- **Points** : chaque équipe qui a choisi juste marque le barème de la question (1 par défaut), **par paire**. En cas de valeurs égales, les deux choix sont justes.
- **Télécommande** : la réponse de la paire en cours (A ou B, avec les valeurs) et les sources, en privé.

## 4. Choix techniques (Claude)

- **Un format décrit des manches « équipe »** dans sa définition :
  - la liste des manches, avec pour chacune son étape d'ouverture et son étape de révélation ;
  - la durée ;
  - une validation de la réponse envoyée ;
  - un calcul des points pour une réponse.
- **Chaque manche a une clé unique** : `<id de l'élément du quiz>#<numéro de manche>`.
- **Le compte à rebours dépend du serveur** :
  - quand l'animateur ouvre une manche équipe, l'état de la partie enregistre une heure de fin, `deadline`, fixée par le serveur ;
  - les réponses arrivées après cette heure sont refusées (`too_late`) ;
  - les écrans affichent le temps restant à partir de cette heure.
- **Stockage** : les réponses d'équipe sont des **tentatives** dans la table existante (`text` = la réponse). La réponse d'une équipe est sa tentative la plus récente pour la manche. Il n'y a **aucune migration de base**.
- **Points à la révélation** :
  - quand l'animateur passe à l'étape de révélation, le serveur calcule et enregistre les points de chaque équipe ;
  - si des points existent déjà pour cette clé de manche, il n'en ajoute pas, pour qu'un retour arrière ne compte pas deux fois ;
  - un retour arrière ne retire pas les points : l'animateur garde la correction manuelle.
- **Instantanés** :
  - la télé et les téléphones reçoivent, pour la manche en cours, la liste des équipes qui ont répondu (sans les réponses) et l'heure de fin ;
  - à la révélation, ils reçoivent la réponse et la justesse de chaque équipe ;
  - chaque téléphone reçoit en plus la réponse actuelle de **sa** équipe.
- **Téléphone** : un registre côté client associe à chaque format son composant de réponse. Les formats de rapidité gardent le champ texte actuel.
- **Images** : le formulaire réutilise la zone « coller, glisser, fichier ou lien » et la recherche Wikimedia du Swap Face, sans cadrage. Les images passent par l'envoi existant.

## 5. Laissé au constructeur

- La mise en page exacte des écrans.
- L'animation du compte à rebours, en ne touchant qu'à `transform` et `opacity`.
