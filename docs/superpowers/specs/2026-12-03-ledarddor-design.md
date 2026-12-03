# Le Dard d'Or — conception de l'application de quiz de soirée

*Nom de l'application : **Le Dard d'Or** (décision de l'animateur). Le repo s'appelle LeDARDDOR.*

*Date : 2026-12-03 · Statut : brouillon à valider*

Les éléments marqués **[choix Claude]** sont des décisions prises par défaut pendant le brainstorm, que le porteur du projet n'a pas tranchées lui-même. Ils peuvent être corrigés.

## 1. Intention

Le porteur du projet (appelé « l'animateur » ci-dessous) organise régulièrement des soirées quiz avec le même groupe d'amis. Jusqu'ici, chaque quiz est un PowerPoint projeté ou casté sur une télé. Deux équipes s'affrontent, des gens viennent au tableau pour des épreuves, et les autres crient les réponses.

Le problème à régler : **le bordel**. On ne sait pas qui a répondu en premier, les scores se comptent à la main, et préparer un quiz demande beaucoup de travail (montages de visages sur des sites externes, recherches, slides animées une par une).

L'application doit :

1. **Faire jouer** : un écran principal casté sur la télé et les téléphones des joueurs, connectés en temps réel. Certaines réponses se tapent sur le téléphone, d'autres se disent à l'oral et l'animateur les valide. L'écran réagit en direct : bonne réponse, équipe gagnante, scores.
2. **Rendre la création facile** pour multiplier les thèmes et les questions drôles. C'est l'objectif à long terme qui motive le plus l'animateur (« la génération par thème, ça me chauffe »).

## 2. Ce qui existe aujourd'hui

Le PPT de référence est `tremendous.pptx`, qui reste local et hors du repo. Il compte 31 slides au format 16:9 :

- **Une charte** : titres dorés (#b8864b environ), cadres bleu nuit et or, fond blanc, ton potache (« ON KOMBREN PAS », « DU DU DU DU DU DU DUELL CAIBA »).
- **Quatre familles d'épreuves, en alternance**, avec une pause boisson et scores à mi-parcours :
  - **Swap Face** (12 slides, le fil rouge). Le visage de A est collé sur la tête de B (un vrai échange de visage, pas un mélange). Ensuite apparaissent les noms inversés (« Lionel PUTIN / Vladimir MESSI »), puis les deux vraies photos.
  - **On Kombren Pa** (jeux de chiffres) :
    - Juste Prix (somme de 3 objets) ;
    - calcul mental en BO5 ;
    - **classements** : remettre dans l'ordre croissant les dates d'apparition de plats, ou des animaux du plus léger au plus lourd ;
    - **« la taille ça compte ? »** : des comparaisons par paires (Godzilla contre la statue de la Liberté, Jar Jar Binks contre Wembanyama…), il faut dire lequel est le plus grand ;
    - musiques à l'envers ou accélérées (les fichiers audio étaient lus hors du PPT).
  - **Drapeaux** : le drapeau, puis le nom du pays, puis sa carte. Une anecdote géographique est dans les notes.
  - **Duel Caïba** : des duels au tableau (orthographe, calcul mental, grille de visages à nommer), avec 3 vies par équipe.
- **Toutes les animations sont des révélations au clic** (fondu ou apparition). C'est l'animateur qui contrôle le rythme.
- **Les notes de présentateur contiennent** la réponse, une anecdote, et des **points bonus pour les références** (blagues internes du groupe).

## 3. Objectifs, non-objectifs, anti-objectifs

**Objectifs**
- Une soirée se lance en moins de 2 minutes : écran casté, QR code, joueurs dans leur équipe.
- Les épreuves de rapidité sont arbitrées par l'application : la première bonne réponse gagne, sans contestation possible.
- L'animateur pilote tout depuis son téléphone (la télécommande) et y voit ce que les autres ne voient pas.
- Créer une question est plus rapide que de faire la slide équivalente dans PowerPoint.
- Un thème complet peut être généré en quelques minutes, puis relu et validé par l'animateur.

**Non-objectifs**
- Un produit public ou multi-organisateurs : il n'y a qu'un seul animateur.
- Des comptes pour les joueurs : un pseudo et une équipe suffisent.
- Des applications natives : tout passe par le navigateur.
- Le mode hors-ligne : il y a toujours du réseau.
- La monétisation.

**Anti-objectifs** (ce qui serait un échec même si « ça marche »)
- Des amis qui n'arrivent pas à rejoindre pendant que tout le monde attend.
- L'écran télé ou les téléphones qui dévoilent une réponse avant la révélation, y compris le mot du Duel.
- Des faits inventés : une valeur sans source n'entre pas dans le quiz.
- Une bonne réponse refusée pour une faute de frappe, sans possibilité de rattrapage.

## 4. Contraintes

- Tous les participants sont dans la même pièce, et il y a toujours du réseau (Wi-Fi ou 4G).
- L'écran principal est un onglet de navigateur casté sur la télé (Chromecast, cast d'onglet, ou télé avec navigateur).
- Les joueurs ont des téléphones variés (iOS et Android) et n'installent rien.
- On compte environ 4 à 20 joueurs, et quelques soirées par mois.
- L'interface est en français.
- Les contenus (photos de célébrités, musiques) sont à usage privé : ils ne vont **jamais dans le repo GitHub, qui est public**. Ils vivent dans le stockage de l'application.
- Le coût doit rester proche de zéro. Seul le Swap Face généré par service en ligne coûte quelque chose, environ 1 centime par image.
- **Son :** les navigateurs bloquent l'audio tant que l'utilisateur n'a pas interagi avec la page. L'écran télé demande donc un clic au lancement (« Lancer la soirée »).

## 5. Approches envisagées

| | Approche | Pour | Contre |
|---|---|---|---|
| **A** | **Appli en ligne** (hébergement gratuit) | Marche partout, que les joueurs soient en Wi-Fi ou en 4G. Préparation possible depuis n'importe où. Ne dépend pas du PC de l'animateur. | Mise en place initiale. Limites des offres gratuites. |
| B | Appli servie par le PC de l'animateur sur le Wi-Fi | Aucun hébergement, données sur disque | Beaucoup de box et de Wi-Fi « invités » isolent les appareils entre eux. Les joueurs en 4G sont exclus. Pas de PC, pas de soirée. |
| C | PC de l'animateur + tunnel internet | Gratuit, et pas de problème de Wi-Fi | Le PC doit tourner toute la soirée. Une pièce fragile en plus. |

**Choix de l'animateur : A.** L'argument décisif : éliminer le risque « mes amis n'arrivent pas à rejoindre ».

## 6. Concepts

- **Format** : une mécanique de jeu réutilisable (Swap Face, Juste Prix…). Il définit les champs à remplir, la séquence de révélation à l'écran, le mode de réponse et le calcul des points.
- **Question** : un contenu rempli dans un format. Elle appartient à un **thème** (« Sportifs », « Star Wars »…).
- **Thème** : une collection de questions, qui forme la banque de questions de l'animateur.
- **Quiz** : la playlist d'une soirée, c'est-à-dire des questions piochées dans les thèmes, dans un ordre choisi, entrecoupées d'écrans spéciaux (titre, pause scores, fin).
- **Partie** : une exécution en direct d'un quiz, avec un code de salle, des équipes, des joueurs et des scores.
- **Équipe** : **le plus souvent 2, parfois 3 ou 4** (décision de l'animateur). Tout le jeu doit fonctionner de 2 à 4 équipes, mais l'expérience à 2 équipes est prioritaire. Chaque équipe a un nom et une couleur.
- **Joueur** : un pseudo, une équipe, et son téléphone.
- **Historique « déjà joué »** : il retient quelles questions ont été jouées et quand. Le groupe étant toujours le même, l'Atelier signale les questions déjà vues.

## 7. Les quatre interfaces

### 7.1 Écran télé (`/ecran`)

C'est l'affichage public, casté sur la télé. Il n'est jamais interactif pendant le jeu, hormis le clic de lancement qui débloque le son.

Il affiche :
- l'accueil, avec le QR code et le code de salle ;
- la question en cours et ses révélations successives ;
- les comptes à rebours ;
- qui a trouvé, avec les couleurs d'équipe ;
- les scores.

Il est lisible à 4 mètres : gros textes, contrastes forts. Les transitions reprennent l'esprit du PPT (fondu, apparition) **[choix Claude]**.

### 7.2 Téléphone joueur (`/jouer`)

- **Rejoindre** : on scanne le QR code (ou on saisit le code), puis on donne un pseudo et une équipe. Après un rechargement, le joueur revient dans la même équipe sans rien ressaisir.
- **Pendant une question** : le joueur voit un champ de saisie, ou des boutons selon le format, plus son état (« raté, réessaie ! », « attendez votre tour », « l'équipe B a trouvé »).
- **Ne révèle jamais la réponse** avant l'écran télé.

### 7.3 Télécommande de l'animateur (`/animer`)

C'est la vue présentateur sur le téléphone de l'animateur, et elle exige d'être connecté.

- Elle avance ou recule dans les étapes de révélation et les questions.
- Elle affiche **en privé** la réponse, les notes, les anecdotes, les sources, et le mot ou le calcul du Duel.
- Elle reçoit le fil des réponses envoyées en direct. L'animateur peut **valider manuellement une réponse refusée** (rattrapage des fautes de frappe) ou en annuler une.
- Elle porte les boutons ✅ / ❌ pour les épreuves orales.
- Elle permet d'**attribuer des points bonus** à une équipe à tout moment (les « REF ») et de corriger un score.
- Elle lance, met en pause et rejoue la musique, et peut basculer de la version modifiée à l'originale.
- Elle démarre, met en pause et prolonge les comptes à rebours.

L'animateur a dit que cette partie l'intéresse particulièrement. On la détaillera plus tard en interface, mais les fonctions ci-dessus font partie du périmètre.

### 7.4 Atelier (`/atelier`)

C'est l'espace de création, réservé à l'animateur et utilisable sur ordinateur comme sur téléphone. On y gère les thèmes, les questions et les quiz, et on y importe des packs de thème (section 10).

## 8. Déroulé d'une soirée

1. L'animateur ouvre `/ecran` sur son ordinateur, choisit un quiz, clique sur « Lancer » (ce qui débloque le son) et caste l'onglet.
2. Il ouvre `/animer` sur son téléphone.
3. Les joueurs scannent le QR code et rejoignent une équipe. L'écran affiche les équipes qui se remplissent.
4. L'animateur déroule la playlist. Chaque question suit les étapes de son format, et l'animateur passe d'une étape à l'autre depuis la télécommande.
5. Les scores sont tenus automatiquement. **L'animateur peut afficher les scores à l'écran à n'importe quel moment** (décision de l'animateur), d'un bouton de la télécommande. Il revient ensuite exactement où il en était, y compris au milieu d'une question. Les pauses prévues dans le quiz affichent aussi les scores.
6. Écran de fin, avec le classement et la **remise du Dard d'Or** à l'équipe gagnante. L'animateur prévoit un vrai trophée (coupe ou t-shirt) à remettre en même temps. L'écran met donc la scène en valeur : nom de l'équipe, ses joueurs, et une célébration visuelle **[choix Claude pour la mise en scène]**. Les questions jouées sont marquées « déjà joué ».

**Règles communes de réponse**
- **Tout membre d'une équipe peut répondre** depuis son téléphone. Plusieurs téléphones par équipe, c'est voulu : ça implique plus de monde.
- Dans les épreuves de rapidité, **la première bonne réponse reçue par le serveur gagne**. C'est le serveur qui arbitre, pas l'horloge des téléphones.
- **Aucun blocage après une mauvaise réponse : les joueurs peuvent envoyer autant de réponses qu'ils veulent, aussi vite qu'ils veulent.** C'est la décision de l'animateur pour le Swap Face, étendue aux autres formats de rapidité par souci de cohérence **[choix Claude]**. Le serveur doit encaisser des rafales de réponses sans ralentir.
- Par défaut, une manche gagnée rapporte 1 point. Le barème est réglable par question **[choix Claude]**.

**Tolérance des réponses tapées [choix Claude, détails laissés au constructeur]**
- Les réponses sont normalisées : minuscules, accents retirés, ponctuation et espaces superflus supprimés, ordre des mots indifférent quand c'est pertinent.
- Les petites fautes sont acceptées, par une distance d'édition proportionnelle à la longueur. Le constructeur calibre le seuil.
- Chaque question peut lister des **variantes acceptées** (par exemple « Kirghizstan » et « Kirghizistan »).
- L'animateur peut valider à la main, depuis la télécommande, une réponse refusée.

**Validation manuelle et rapidité [choix Claude]**
- La manche se ferme dès la première réponse acceptée, qu'elle ait été acceptée automatiquement ou par l'animateur.
- Tant que la manche est ouverte, la télécommande montre les réponses refusées avec un bouton « valider ». Une réponse ainsi validée gagne la manche.
- Une fois le gagnant affiché, c'est définitif. L'animateur peut toujours corriger les scores à la main.

## 9. Formats

Pour chaque format : ce que l'animateur saisit, ce que l'écran montre, comment on répond et comment on marque.

### 9.1 Swap Face (rapidité)
- **Saisie** : la personne A et la personne B (prénom et nom), une ou deux images échangées, les deux photos originales, une note facultative.
- **Noms inversés, calculés automatiquement** : prénom de A + nom de B, et prénom de B + nom de A (« Lionel PUTIN », « Vladimir MESSI »). Ils restent modifiables, pour les noms composés par exemple.
- **Écran** : l'image échangée → *(les joueurs tapent)* → les noms inversés → les photos originales.
- **Réponse** : il faut taper **un nom inversé complet**. L'un des deux suffit, mais trouver une seule personne ne vaut rien. C'est tout ou rien, décision de l'animateur.
- **Points** : la première équipe qui tape un nom inversé complet gagne la manche.

### 9.2 Drapeaux (rapidité)
- **Saisie** : le pays. Drapeau, carte de localisation et variantes de nom sont obtenus automatiquement (§10.2). Note et anecdote facultatives.
- **Écran** : le drapeau → *(on tape)* → le nom du pays et l'équipe gagnante → la carte et l'anecdote.
- **Points** : la première bonne réponse.

### 9.3 Géographie : silhouette (rapidité)
- C'est une idée de l'animateur : on montre uniquement le contour d'un pays, et il faut le deviner sur le téléphone.
- Même mécanique que les Drapeaux, avec la silhouette générée depuis des données géographiques libres.

### 9.4 Classement (« remettre dans l'ordre »)
Ce sont les « Oh Ouiiii » (dates d'apparition de plats) et « Les Zanilourd » (animaux du plus léger au plus lourd) du PPT.
- **Saisie** : la consigne (« du plus ancien au plus récent », « du plus léger au plus lourd »), de 4 à 10 éléments (image, nom, valeur, unité), **une source obligatoire (lien) par valeur** et une anecdote facultative par élément.
- **Écran** : les éléments mélangés, sans les valeurs → un compte à rebours pendant lequel chaque équipe ordonne les éléments sur ses téléphones → les éléments se replacent un par un dans le bon ordre, avec leur valeur.
- **Réponse** : sur le téléphone, on réordonne les éléments par glisser-déposer. **Chaque membre de l'équipe voit le même classement partagé et peut le modifier ; celui qui est en place à la fin du temps compte** **[choix Claude]**.
- **Points** : **1 point par élément bien placé**, décision de l'animateur. Chaque équipe marque selon son propre classement.
- **Bonus** : les références attendues (par exemple « l'ortolan de la vidéo de Maïté ») sont notées dans les notes, et l'animateur les attribue depuis la télécommande.

### 9.5 Comparaison (« La taille ça compte ? »)
- **Saisie** : une série de paires (deux images, deux noms, deux valeurs, une unité, une source par valeur). La consigne est « lequel est le plus grand ? », ou toute autre grandeur.
- **Écran** : paire par paire, on voit les deux éléments → chaque équipe choisit A ou B sur ses téléphones, avec un compte à rebours → les valeurs sont révélées.
- **Réponse** : deux gros boutons A et B sur le téléphone. Le dernier choix envoyé par l'équipe compte **[choix Claude]**.
- **Points** : 1 point par paire, pour chaque équipe qui a choisi juste **[choix Claude]**.

### 9.6 Juste Prix (tour par tour)
- **Saisie** : de 1 à N objets (nom, description, image, prix en euros entiers). La cible est le **total**, comme dans le PPT.
- **Déroulé**, décrit par l'animateur :
  1. une équipe a **1 minute** pour soumettre un prix en euros entiers. **N'importe quel membre peut envoyer le prix, et son envoi vaut pour toute l'équipe** (décision de l'animateur). Une étape de confirmation avant l'envoi évite les fausses manips **[choix Claude]** ;
  2. l'écran affiche **« C'est plus ! »** ou **« C'est moins ! »**, avec l'historique des propositions ;
  3. cette équipe est verrouillée, et c'est au tour de l'équipe suivante ;
  4. on tourne entre toutes les équipes jusqu'à ce que l'une d'elles trouve **à l'euro près**.
- **Si le temps d'une équipe expire, elle passe son tour [choix Claude].** Le premier tour change à chaque manche **[choix Claude]**.
- **Écran à la fin** : le détail des prix de chaque objet, puis le total.
- **Points** : l'équipe qui trouve le prix exact.

### 9.7 Musique (MP3)
- **Saisie** : un fichier MP3 importé, le titre, l'artiste, un effet (aucun / à l'envers / accéléré, avec un facteur réglable) et éventuellement le début et la fin de l'extrait.
- Les effets sont appliqués **par l'application** (traitement audio dans le navigateur) : l'animateur n'importe que l'original.
- **Écran** : un visuel d'écoute → l'extrait modifié, que l'animateur peut rejouer → la révélation du titre et de l'artiste → l'extrait original.
- **Réponse** : les joueurs tapent le titre, l'artiste, ou les deux.
- **Points**, décidés par l'animateur : **l'artiste et le titre rapportent chacun des points**, et il n'est pas nécessaire d'avoir les deux. Concrètement, 1 point pour la première équipe qui trouve l'artiste, 1 point pour la première qui trouve le titre **[choix Claude pour le détail]**.

### 9.8 Duel (oral, validé par l'animateur)
Ce sont les « Duel Caïba » du PPT : des personnes viennent au tableau.
- **Saisie** : la variante (orthographe, calcul mental, grille de visages) et la liste des items (mots, calculs avec leur résultat, ou visages avec leur nom).
- **Déroulé**, décrit par l'animateur :
  1. chaque équipe envoie **3 personnes**, qui sont ses 3 vies (nombre réglable) ;
  2. l'item à soumettre (mot à épeler, calcul) s'affiche **uniquement sur la télécommande**. L'animateur le lit à voix haute ;
  3. l'animateur valide ✅ ou ❌, et la réponse s'affiche alors à l'écran ;
  4. sur un ❌, la personne retourne s'asseoir et l'équipe perd une vie ;
  5. les équipes jouent à tour de rôle, et la première qui n'a plus personne perd. **À 3 ou 4 équipes, une équipe sans vie est éliminée et sort du tour de rôle, et la dernière équipe encore debout gagne [choix Claude].**
- **Calcul mental** : c'est la variante Duel au tableau (décision de l'animateur), et elle remplace le « calcul mental en BO5 » du PPT.
- **Écran** : la variante, les vies de chaque équipe (cœurs), l'équipe dont c'est le tour, puis la réponse après validation.
- **Variante grille de visages (jeu de mémoire)**, décrite par l'animateur :
  1. la grille (une vingtaine de visages) s'affiche à l'écran pendant **30 secondes**, puis disparaît ;
  2. chacun son tour, les personnes au tableau nomment un visage de la grille ;
  3. **une personne qui répète un visage déjà dit, ou qui cite un visage absent de la grille, a perdu** (elle se rassoit, et son équipe perd une vie).

  La télécommande affiche la liste des visages et coche ceux déjà cités, pour que l'animateur repère les répétitions d'un coup d'œil. **À l'écran, chaque visage validé réapparaît à sa place dans la grille [choix Claude].** La grille se reconstitue au fil du duel, et le public voit ce qui a déjà été dit.
- **Points** : l'équipe survivante gagne la manche. Le barème est réglable, et le PPT prévoyait parfois 3 points.

### 9.9 Plus tard
- **Blind test Spotify** : la musique est lue normalement via le compte Premium de l'animateur, et les joueurs tapent l'artiste ou le titre (même barème qu’au 9.7). Spotify ne fournit pas le fichier audio, donc aucun effet n'est possible sur ces morceaux. Le format Musique doit être conçu avec une **source audio interchangeable** (MP3 aujourd'hui, Spotify demain).
- D'autres formats seront ajoutés au fil des envies. L'architecture des formats doit permettre d'en ajouter un sans toucher aux autres.

## 10. Création des questions : la stratégie long terme

Trois niveaux d'aide qui s'empilent.

### 10.1 Niveau 1 : formulaire guidé
Chaque format a son formulaire, avec ses champs, le glisser-déposer d'images et un aperçu de ce que l'écran affichera. C'est la base, toujours disponible, et elle permet aussi d'importer une image faite ailleurs, par exemple un swap fait avec FaceFusion sur le PC de l'animateur.

### 10.2 Niveau 2 : création assistée
- **Photos de personnes** : à partir d'un nom, l'Atelier propose des photos trouvées sur Wikipédia ou Wikimedia, et l'animateur choisit ou importe la sienne.
- **Swap Face généré** : à partir des deux photos, l'Atelier génère les échanges de visage (A sur B, B sur A) via un **service en ligne de génération d'images** **[choix Claude : Replicate ou fal.ai, à départager par le constructeur]**. L'animateur a constaté que les outils n'ont pas tous le même niveau : l'Atelier génère donc **avec 2 ou 3 modèles côte à côte**, et l'animateur garde le meilleur résultat. La clé d'API reste côté serveur.
- **Drapeaux, cartes, silhouettes** : ils sont produits automatiquement à partir du nom du pays, avec des jeux de données libres (drapeaux SVG, contours de pays). La carte de localisation est **générée** (le pays en surbrillance sur un fond de carte) plutôt que récupérée en image **[choix Claude]**.
- **Musique** : l'animateur importe un MP3, choisit l'effet et le règle à l'écoute.

### 10.3 Niveau 3 : génération par thème (packs générés par Claude Code)
- L'animateur demande à Claude Code, dans ce repo : « fais-moi un thème Star Wars ». Claude Code fait les recherches et produit un **pack de thème** : un fichier de description et des médias, dans un dossier local ignoré par git.
- Le pack est **importé dans l'Atelier**, en mode brouillon. L'animateur relit chaque question, puis garde, modifie ou jette.
- **Règle d'or pour les faits chiffrés** (classements, comparaisons, prix) : chaque valeur vient avec **une source vérifiable**. Si aucune source fiable n'est trouvée, la question est marquée « introuvable » au lieu d'être inventée. C'est une exigence de l'animateur.
- Les Swap Face d'un pack peuvent arriver sous forme de paires de noms avec leurs photos. La génération du swap se fait ensuite à l'import, ou dans l'Atelier.
- **Le format du pack est documenté dans le repo** (schéma et exemple), avec les consignes de génération, pour que n'importe quelle future session Claude Code produise des packs valides.
- **Pourquoi ce choix [choix Claude] :** aucun coût d'API supplémentaire (l'abonnement Claude existant suffit), la génération profite de la recherche web, et l'Atelier reste simple. On pourra plus tard ajouter un bouton « générer » directement dans l'Atelier, via l'API Claude.

### 10.4 Banque et historique
- Les questions sont rangées par thème, avec recherche et filtre par format.
- Un quiz se compose en piochant dans les thèmes, et l'Atelier signale les questions **déjà jouées** (avec la date).

## 11. Choix techniques [choix Claude]

L'animateur a parlé de résultats, pas d'outils : ces choix sont les miens.

- **Application web en TypeScript**, avec **Next.js** pour un seul projet qui regroupe les quatre interfaces et les routes serveur.
- **Hébergement : Vercel** (offre gratuite).
- **Données, temps réel, fichiers et connexion de l'animateur : Supabase** (offre gratuite), qui fournit une base Postgres, des canaux temps réel, le stockage des images et des MP3, et l'authentification de l'animateur seul. Les joueurs sont anonymes.
- **L'arbitrage se fait côté serveur** :
  - les réponses passent par une opération atomique (fonction en base, ou route serveur) qui détermine sans ambiguïté le premier gagnant ;
  - les comptes à rebours reposent sur une heure de fin fixée par le serveur ;
  - l'état de la partie (question, étape, scores) fait foi côté serveur, et les écrans s'y abonnent.
- **Les réponses attendues ne sont jamais envoyées aux téléphones des joueurs, ni à l'écran télé avant la révélation.** La vérification se fait côté serveur.
- **Audio** : il est traité par l'API audio du navigateur (inversion, vitesse) sur l'écran télé.
- **Piège de l'offre gratuite Supabase** : un projet inactif pendant 7 jours est mis en pause. Il faut prévoir une tâche planifiée (cron Vercel) qui le sollicite régulièrement, ou accepter de le réveiller avant une soirée.

## 12. Feuille de route proposée

L'ordre est réglable par l'animateur. La logique : avoir une soirée jouable tôt, puis automatiser la création.

1. **Soirée jouable**
   - les quatre interfaces : écran, joueur, télécommande, Atelier minimal en formulaire ;
   - équipes, scores, révélations par étapes ;
   - formats **Swap Face, Drapeaux, Classement, Comparaison, Juste Prix, Duel**.
2. **Création assistée et packs**
   - photos automatiques, Swap Face généré (multi-modèles), drapeaux, cartes et silhouettes automatiques ;
   - format **Géographie** ;
   - format **Musique MP3** avec ses effets ;
   - format de pack et import ;
   - documentation pour la génération par Claude Code.
3. **Banque et confort** : thèmes, « déjà joué », composition de quiz plus riche, finitions visuelles et sonores.
4. **Plus tard** : blind test Spotify, nouveaux formats, bouton « générer » dans l'Atelier.

## 13. Laissé au constructeur

- Le modèle de données détaillé, l'organisation du code et la manière de rendre les formats ajoutables (registre, interface commune).
- Le calibrage de la tolérance aux fautes.
- L'identité visuelle : s'inspirer de la charte bleu nuit et or du PPT, en version « soirée » lisible de loin.
- Le choix précis des modèles de Swap Face et du fournisseur (Replicate ou fal.ai), selon la qualité constatée sur des visages de test.
- La reconnexion des joueurs, la gestion d'un joueur qui change d'équipe, et les sons d'ambiance (buzz, victoire).
- La stratégie de tests. Les règles d'arbitrage (premier gagnant, tour par tour, vies du Duel) doivent être couvertes en priorité.

## 14. Questions ouvertes

Aucune question bloquante. Aucune date de soirée n'est prévue : on construit l'appli d'abord, sans contrainte de calendrier (décision de l'animateur).
