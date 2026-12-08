# Génération automatique des pages de quiz — design

## Pourquoi

L'animateur veut monter un quiz sans tout saisir à la main : un bouton « Générer » remplit une page,
il garde ce qui lui plaît et remplace le reste à la main. Pas d'IA payante ni de clé API : tout repose sur
une **base de référence** (gros fichiers de données dans l'appli) construite une fois, gratuitement, depuis
Wikidata / Wikipédia et des listes choisies à la main. Ce que la base ne couvre pas (Juste Prix, thèmes libres
comme « Ballons d'or par année ») se demande à Claude Code dans la conversation.

## Objectifs

- Bouton « Générer » pour : Drapeaux (page de 6), Mémoire (Duel Visages, 20 visages), Duel orthographe,
  Classement, Comparaison.
- Tout ce qui est généré passe par le formulaire habituel de l'atelier : modifiable, chaque élément
  remplaçable individuellement (« Changer » = nouveau tirage pour cet élément seul).
- Jamais de doublon avec ce qui existe déjà dans la banque de questions (pays, visages, mots).
- Duel orthographe : en cas d'égalité pendant la partie, l'animateur ajoute des mots depuis la télécommande.
- Base de référence riche : milliers de personnes connues, centaines d'animaux (poids), de monuments
  (hauteur), de personnages fictifs (taille), de mots classés par difficulté.

## Non-objectifs

- Pas d'IA appelée par l'appli, pas de clé API, rien de payant.
- Juste Prix et Swap Face : pas de bouton (pas de source de prix gratuite ; reconnaître un visage n'est pas
  possible). Swap Face reste tel quel (l'animateur tape les 2 noms). Juste Prix : demandé à Claude Code.
- Pas de nouveau parcours « création de quiz page par page » : on s'insère dans l'atelier existant.

## Anti-objectifs (échec même si « ça marche »)

- Un chiffre faux présenté comme vrai : chaque valeur garde sa source, visible dans le formulaire.
- Des personnes obscures : la Mémoire ne doit tirer que des gens/personnages très connus en France.
- Une génération lente ou fragile le soir de la préparation : rien n'interroge Wikidata au clic.

## Contraintes

- Next.js 16 / React 19 / TS strict / Supabase, repo public : la base de référence (noms, chiffres,
  noms de fichiers d'image) peut être versionnée, **aucun fichier image** dans le repo.
- Les images choisies sont copiées dans le stockage Supabase au moment de la génération, comme les
  imports actuels (`fetchViaServer` / `uploadImage`, `src/server/remote-image.ts`).
- Wikidata limite les requêtes (429, 502, 504 observés) : le script de construction pagine par petites
  requêtes, attend entre deux, reprend là où il s'est arrêté.
- Données Wikidata inégales (le lion a 3 poids : mâle, femelle, nouveau-né ; l'éléphant aucun).
  Décision de l'animateur : **pour un animal, toujours garder le poids le plus élevé**. Animaux : Wikidata
  (valeur maximale) + liste rédigée à la main pour les animaux connus sans poids. Tailles des personnages
  fictifs : liste rédigée à la main (avec source), Wikidata pour les images.
- Aucune écriture en base Supabase pendant la construction ; les générations écrivent seulement quand
  l'animateur enregistre (sauf Drapeaux, qui crée directement ses 6 questions : voir plus bas).

## Approches envisagées

- **A (retenue) — base de référence construite une fois, versionnée dans l'appli.** Rapide au clic,
  gratuite, rafraîchie en relançant le script. Coût : un script de construction à maintenir, des fichiers
  de quelques Mo.
- B — interroger Wikidata à chaque clic. Écartée : lent, souvent en erreur (constaté), dépend du réseau
  le soir de la préparation.
- C — liste entièrement écrite à la main. Écartée seule : plafonne à quelques centaines ; conservée en
  complément pour animaux, personnages fictifs, manga/jeux vidéo et mots.

## Conception

### 1. Base de référence — `src/data/reference/*.json`

Lue côté serveur seulement. Un fichier par jeu de données, chaque entrée :

| Fichier | Champs | Cible |
|---|---|---|
| `people.json` | `id` (QID), `name` (fr), `category` (cinema, musique, sport, tele, politique, histoire, aventure, manga, jeu-video, dessin-anime, autre), `fame` (nb de langues Wikipédia), `image` (source) | ≥ 3 000 |
| `animals.json` | `id`, `name`, `weightKg` (adulte moyen), `source`, `image` | ≥ 300 |
| `monuments.json` | `id`, `name`, `heightM`, `country`, `source`, `image` | ≥ 300 |
| `fictional.json` | `id`, `name`, `heightM`, `work` (œuvre), `source`, `image` | ≥ 200 |
| `words.json` | `word`, `level` (1 à 5), `def` (courte) | ≥ 600 |

`image` = `{ kind: 'commons', file }` ou `{ kind: 'wiki', lang, title }` (image de page Wikipédia, y
compris l'anglais avec `pilicense=any` pour les personnages de manga / jeux vidéo, souvent absents de Commons).
Une entrée sans image trouvée n'est pas gardée (sauf `words.json`).

### 2. Script de construction — `scripts/build-reference.ts` (versionné)

- Personnes : Wikidata, humains (`P31 Q5`) avec image (`P18`), triés par nombre de liens Wikipédia,
  catégorie déduite de l'occupation (`P106`) ; + personnages fictifs célèbres (manga, jeux vidéo, dessins
  animés) depuis une liste de noms rédigée à la main, image résolue via Wikipédia.
- Monuments : Wikidata (patrimoine `P1435` ou classes de bâtiments/structures) avec hauteur `P2048`
  convertie en mètres, filtrés par notoriété.
- Animaux, personnages fictifs avec taille, mots : listes rédigées à la main dans
  `scripts/reference-seeds/*.ts` ; le script y ajoute images et identifiants, et échoue bruyamment sur
  une entrée invalide (valeur absente, unité incohérente).
- Requêtes lentes : petites pages, pause, reprise sur cache local (`scripts/.cache/`, ignoré par git).

### 3. Générateurs — `src/lib/generate/*.ts` (fonctions pures, testées)

Entrée : jeu de données + exclusions (ce qui est déjà dans la banque) + aléa injectable. Sortie : le
contenu du format (mêmes types que `definition.ts`), images encore sous forme de source.

- **Drapeaux** : 6 pays (liste `src/lib/countries.ts`) absents de toutes les questions Drapeaux existantes.
- **Mémoire** : 20 personnes, catégories cochées (« Tout » par défaut), mélange de catégories, exclut les
  noms déjà dans une question Visages ; tirage pondéré par notoriété.
- **Orthographe** : N mots (défaut 20) du niveau 1 au 5, ordre croissant, avec définitions, exclut les
  mots déjà utilisés.
- **Classement** : jeu de données au choix (animaux/poids, monuments/hauteur, personnages fictifs/taille),
  N éléments (défaut 5) aux valeurs bien écartées (pas d'égalité ni de quasi-égalité), consigne et unité
  pré-remplies (« Du plus léger au plus lourd », kg).
- **Comparaison** : paires de valeurs proches mais distinctes (rapport entre 1,1 et 1,5), en mélangeant
  les jeux de même grandeur (monument contre personnage fictif en mètres ; animal contre animal en kg).

### 4. Route serveur — `POST /api/host/generate`

`{ format, options }` → `requireHost`, lit la banque pour les exclusions, appelle le générateur, copie
les images dans le stockage, renvoie le contenu prêt pour le formulaire. Variante « un seul élément »
pour le bouton « Changer » (avec les éléments déjà présents à exclure).

### 5. Atelier

- Chaque formulaire concerné gagne un bouton « Générer » (avec ses options : catégories, jeu de données,
  nombre) qui remplit le formulaire, et un bouton « Changer » par élément. Rien n'est enregistré avant
  « Enregistrer ».
- Éditeur de quiz : bouton « Ajouter une page de 6 drapeaux » qui crée les 6 questions dans un thème
  « Drapeaux » (créé s'il n'existe pas) et les ajoute à la suite dans le quiz ; chacune reste modifiable.
  Les anecdotes restent vides (à remplir à la main).

### 6. Duel orthographe en direct

Sur la télécommande, quand la manche est ouverte : bouton « Ajouter 5 mots » qui ajoute à la question
en cours des mots plus difficiles que le dernier, non encore utilisés. Les mots sont **ajoutés à la fin**
(jamais insérés ni retirés), pour que l'historique des jugements reste valide. La partie lit le contenu
des questions dans la banque (`getQuizItems` joint `questions`) : les mots ajoutés restent donc dans la
question (choix assumé), et tout cache des lignes du quiz côté serveur (`quizRows` dans `game-service.ts`)
doit être invalidé après l'ajout. Commande hôte dédiée, atomique comme les autres (`commitIfChanged`).

### 7. Pages demandées à Claude Code (Juste Prix, thèmes libres)

Hors code de l'appli. Claude prépare le contenu, le montre, et ne l'écrit en base qu'après accord.

## Ordre de livraison

1. Base de référence + script de construction.
2. Drapeaux + Mémoire.
3. Orthographe + ajout de mots en direct.
4. Classement + Comparaison.

## Laissé au constructeur

Seuils exacts de notoriété, mise en page des boutons, format exact du cache, découpage des listes
manuelles, nombre de requêtes par page Wikidata.
