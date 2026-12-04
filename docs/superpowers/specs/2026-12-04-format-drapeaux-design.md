# Format Drapeaux et branchement multi-format

Statut : 4 décembre 2026. L'animateur est absent ce matin. Il a délégué les décisions (« je t'autorise à prendre les décisions pour avancer et faire les différents jeux, je testerai quand je reviendrai »). La mécanique du format vient de la conception générale déjà validée (`2026-12-03-ledarddor-design.md`, §9.2 et §10.2). Les autres décisions de ce document sont **des choix de Claude**, à corriger au retour de l'animateur.

## 1. Intention

C'est le deuxième format jouable après le Swap Face, et le plus simple à ajouter : une épreuve de rapidité, déjà gérée par le moteur. C'est aussi l'occasion de rendre l'appli **multi-format**, ce qui servira à tous les formats suivants (Comparaison, Classement, Juste Prix, Duel). Aujourd'hui, l'atelier, l'écran télé et les pages d'édition ne connaissent que le Swap Face.

## 2. Objectifs, non-objectifs

- **Objectifs** :
  - un format **Drapeaux** :
    - le drapeau s'affiche, les joueurs tapent le pays et la première bonne réponse gagne ;
    - puis le nom du pays et l'équipe gagnante s'affichent ;
    - puis l'anecdote ;
  - une **création assistée** : on tape le pays, et le drapeau et les variantes de nom arrivent tout seuls ;
  - l'atelier propose de créer une question de **chaque format**. L'écran télé et l'édition choisissent le bon affichage selon le format.
- **Non-objectifs** :
  - la **carte de localisation**, repoussée au format Géographie (étape 2 de la feuille de route), qui demande des données de contours de pays ;
  - les autres formats (plans suivants) ;
  - le style rouge et or.

## 3. Mécanique (spec §9.2)

- **Étapes** :
  - **étape 0** : le drapeau seul. La manche est ouverte et les joueurs tapent ;
  - **étape 1** : le nom du pays et le bandeau de l'équipe gagnante (comme au Swap Face) ;
  - **étape 2** : le drapeau, le nom et l'anecdote (si elle existe).
- **Réponses acceptées** : le nom du pays et ses variantes. La tolérance aux fautes est celle qui existe déjà (`matchesAnswer`).
- **Points** : la première bonne réponse, avec le barème de la question (1 par défaut).
- **Téléphone** : aucun changement, c'est le champ de saisie générique des épreuves de rapidité.
- **Télécommande** : la réponse affiche le pays et ses variantes, et la note reste privée.

## 4. Choix de Claude

- **Contenu enregistré** :
  - `countryCode` : code ISO à 2 lettres en minuscules, ou vide pour un drapeau personnalisé ;
  - `country` : le nom affiché ;
  - `aliases` : les variantes acceptées ;
  - `flagImage` : le chemin dans notre stockage ;
  - `anecdote` et `note` : facultatives.
- **Liste des pays dans le code** (`src/lib/countries.ts`) :
  - les 193 États membres de l'ONU, plus le Vatican, la Palestine, le Kosovo et Taïwan ;
  - le nom français usuel et les variantes courantes, par exemple Kirghizstan / Kirghizistan, Pays-Bas / Hollande, États-Unis / USA, Birmanie / Myanmar, RDC.
  - C'est une liste fixe et testée, plutôt que `Intl.DisplayNames`, dont les noms varient selon le navigateur et contiennent des parenthèses.
- **Drapeau** :
  - l'image PNG de flagcdn.com (`https://flagcdn.com/w1280/<code>.png`, service gratuit sans clé) est recopiée dans notre stockage à la création ;
  - elle passe par la route de récupération sûre et l'envoi existants. Le jeu ne dépend donc pas de flagcdn le soir même ;
  - on peut aussi coller ou importer son propre drapeau (région, drapeau historique ou fantaisie) avec la zone d'image du Swap Face.
- **Écran télé** :
  - le drapeau est affiché en entier, sans recadrage (`object-contain`), sur un fond neutre, en grand ;
  - le nom du pays est en gros, en or ;
  - l'anecdote est en texte lisible à 4 m.
- **Branchement multi-format** :
  - chaque format décrit un `summary`, la ligne affichée dans la liste d'un thème ;
  - un registre côté client associe à chaque format son affichage télé et son formulaire ;
  - l'atelier affiche un bouton « Nouvelle question » par format (`?format=` dans l'URL) ;
  - l'édition ouvre le formulaire du format de la question ;
  - la validation serveur accepte tous les formats enregistrés.

## 5. Laissé au constructeur

- La mise en page exacte du formulaire et de l'écran.
- La manière de suggérer les pays pendant la saisie (`datalist` suggéré).
