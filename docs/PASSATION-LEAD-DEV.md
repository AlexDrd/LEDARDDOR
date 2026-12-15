# Passation — lead dev LeDARDDOR (15/12/2026)

Le projet est un jeu de quiz en soirée. Un animateur prépare des questions dans l'**Atelier**, les assemble en **quiz** et lance une partie. L'**écran télé** (`/ecran/[code]`) affiche les questions. L'animateur pilote au téléphone (`/animer/[code]`, la télécommande) et les équipes répondent depuis leur téléphone.

Le dépôt est propre : le dernier commit, `01b6df3`, contient tout le travail décrit ici.

---

## 1. Règles du propriétaire (non négociables)

- **Répondre en français**, toujours.
- **Ne jamais commiter ni pousser** : laisser les changements non commités sur la branche. Le propriétaire teste lui-même, puis il commite et valide la mise en ligne. Il commite de son côté entre deux sessions.
- **`.env.local`** : ne jamais le lire, l'afficher, le commiter, ni coller un secret. On peut seulement le *charger* dans un processus (`npx tsx --env-file=.env.local …`) sans rien afficher.
- **Dépôt public** :
  - ne jamais commiter de médias, `.superpowers/`, `supabase/.temp` ni `*.pptx` ;
  - ne jamais mettre `SUPABASE_DB_URL` sur Vercel, et le masquer dans toute sortie.
- **Base Supabase réelle** :
  - toute écriture demande le consentement explicite du propriétaire ;
  - les tests d'intégration de `tests/server/atelier.test.ts` (`SUPABASE_TEST=1`) écrivent dans la vraie base : ne pas les lancer sans accord ;
  - une lecture seule est acceptable.
- **Push ou merge** uniquement sur accord explicite.
- Lire `AGENTS.md` : Next.js 16 n'est pas celui que tu connais. Consulte `node_modules/next/dist/docs/` avant d'écrire du code Next.

## 2. Pile et commandes

- **Pile** : Next.js 16 (`cacheComponents: true`), React, TypeScript, Tailwind, zod, Supabase (client admin service-role côté serveur), vitest 5.
- **Commandes** :
  - `npm run dev`, `npm test` (vitest), `npx tsc --noEmit -p .`, `npx eslint src scripts tests` ;
  - `npx tsx scripts/build-reference.ts [jeu]` reconstruit les données de référence (`src/data/reference/*.json`) depuis Wikidata et Wikipédia. Cache dans `scripts/.cache` ; le classement ITTF est mis en cache à la semaine. Jeux de données possibles : `words`, `fictional`, `animals`, `monuments`, `people`, `prices`, `records`, `pongistes`.
- **Accès réseau local** : `allowedDevOrigins: ["192.168.1.*"]` dans `next.config.ts`.

### Pièges connus

- **Vitest sous Windows** : si tous les fichiers échouent avec `Cannot read properties of undefined (reading 'config')`, le dossier courant commence par `c:` en minuscule. Node charge alors vitest deux fois (`C:/` et `c:/`). Lance les tests depuis `C:\Users\…`, avec un C majuscule (en PowerShell : `Set-Location C:\Users\Alex\AntigravityWorkspace\LeDARDDOR`). Ce n'est pas un bug du code.
- **`cacheComponents` et `<Activity>`** : les pages visitées restent montées. L'état React survit à la navigation, et les effets se démontent puis se remontent quand la page redevient visible.
  - `FormatEditor` (`src/formats/ui.tsx`) est donc indexé par `useRouter().bfcacheId`, sinon « Nouvelle question » rouvrirait l'ancien brouillon.
- **PowerShell 5.1** : `Set-Content -Encoding utf8` ajoute un BOM. Préfère Python ou bash pour écrire des fichiers.

## 3. Modèle de données

- **Thème** : un dossier de questions.
  - Un thème qui porte le nom d'un jeu (`themeFormat()` dans `src/formats/registry.ts`, sans tenir compte des accents, de la casse ni d'un « s » final) n'accepte que ce jeu : Swap Face, Drapeaux, Comparaison, Classement, Juste Prix, Duel, Le jeu du raciste.
  - Tout autre nom (« Géographie ») accepte tous les jeux.
- **Question** : un format, un contenu validé par le schéma zod du format, et des points.
- **Quiz** : une suite d'éléments (question, titre, pause Scores) qui pointe vers des questions.
  - `quiz_items.question_id` passe à null quand la question est supprimée.
  - `games.quiz_id` n'a pas de cascade : `deleteQuiz` supprime d'abord les parties.
- **Formats** : `src/formats/<id>/` avec `definition.ts` (schéma, vues), `EditorForm.tsx`, `ScreenView.tsx` et `Preview.tsx`. Le registre est dans `registry.ts` et `ui.tsx`.
  - Formats existants : `swap-face`, `drapeaux`, `comparaison`, `classement`, `juste-prix`, `duel` (variantes orthographe, calcul et visages), `raciste`.
- **Tableaux** : des questions consécutives d'un même format de tableau s'affichent ensemble (`BOARD_SIZE = { drapeaux: 6, raciste: 3 }`, dans `src/server/quiz-rows.ts` avec `withBoards` et `boardPage`).

## 4. Ce qui a été construit (sessions du 9 au 15/12)

### Génération et banque

- **Le serveur de génération** est `src/server/generate.ts`, avec le schéma des entrées dans `generate-input.ts`. Il fournit :
  - `generateContent` : « Générer », qui remplit le formulaire ;
  - `generateOne` : « ↻ Changer » un élément, ou `pick` pour choisir un élément précis trouvé par recherche ;
  - `fillReserve` : « Remplir la réserve », jusqu'à 20 questions **inédites** enregistrées directement ;
  - `searchReference` : la recherche par nom des éditeurs.
- **`bankExclusions(questions)`** (`src/lib/generate/exclusions.ts`) liste ce qui est déjà en banque. La réserve et ↻ ne retirent jamais ces éléments.
- **La pioche du quiz** est dans `src/server/draw.ts`, avec la route `POST /api/host/quiz/draw`. Elle tire des questions jamais utilisées dans un autre quiz. Les drapeaux et les têtes manquants sont générés à la volée.
- **Les routes** :
  - `POST /api/host/generate` (generate et replace) ;
  - `POST /api/host/generate/reserve` ;
  - `GET /api/host/search?kind=mesure|visage|mot|pongiste|prix&q=…&pairSet|rankingSet|unit&questionId`.

### Recherche dans les éditeurs

- **Le composant commun** est `src/formats/shared/NameSearch.tsx`. Le champ Nom propose des suggestions pendant la frappe, avec debounce, clavier et photo. En choisir une remplit valeur, lien et photo ; la photo est copiée dans le stockage via `requestReplace({ kind: 'mesure' | …, pick })`.
- **Comparaison et Classement** : la recherche porte sur **l'unité** de la question (tous les jeux en kg, en m…). Viennent ensuite les éléments « ailleurs dans la base » (`outside`) : photo et lien sont repris, et la valeur est à taper.
- **Étiquette « déjà utilisé »** : l'élément est déjà dans une autre question. La question en cours est exclue grâce à `questionId`.
- **↻ sans contexte de génération** : ↻ marche aussi sur une question rouverte, sans `origin`. La Comparaison et le Classement tirent alors parmi les éléments de la même unité, et les visages parmi toutes les catégories.
- **Juste Prix** : la recherche est dans le champ Nom.
- **Duel orthographe** : un champ ajoute un mot de la base avec sa définition.
- **Drapeaux** : le champ Pays est une simple liste déroulante.

### Données de référence

- **Les longueurs** (record set `longueurs`, famille `fiction`) : vaisseaux de fiction (Destroyer stellaire 1 600 m, Étoile de la mort, Faucon Millenium, Enterprise…) et géants réels.
  - Ce n'est **pas un jeu à part**. Elles sont dans la paire `hauteurs`, renommée « Tailles », et sortent dans toute recherche en mètres.
  - Wikidata n'a pas les dimensions des vaisseaux de fiction : les valeurs ont été saisies à la main dans `scripts/reference-seeds/records.ts`.
- **Le jeu du raciste** (`src/data/reference/pongistes.json`) : uniquement le **top 100 ITTF actuel**, hommes et femmes, soit 33 joueurs.
  - 8 **pièges** : nés en Asie de l'Est, ou d'origine asiatique et nés sur place, qui jouent ailleurs.
  - 25 **leurres** (`decoy: true`) : joueurs d'Asie de l'Est qui jouent pour un pays d'Asie de l'Est.
  - Au tirage, environ 1 tête sur 3 est un leurre (`DECOY_SHARE` dans `src/lib/generate/raciste.ts`).
  - Hong Kong d'avant 1997 est corrigé : Wikidata le rattache au Royaume-Uni.
  - Le 10/12, 22 questions du raciste hors top 100 ont été **supprimées de la base**, avec l'accord du propriétaire. Aucune n'était dans un quiz.
- **Calcul mental** : pas de nombres ronds dans les niveaux simples, quelques-uns dans les niveaux complexes (`ROUND_KEEP`).

### Atelier

- **Liste des thèmes et des quiz** : suppression possible, avec le nombre de questions et de parties concernées.
- **Page d'un thème** (`src/components/ThemeQuestions.tsx` et `src/formats/question-groups.ts`) :
  - un bloc repliable par jeu, avec le nombre de questions et d'inédites ;
  - un filtre Toutes / Jamais utilisées / Déjà utilisées et une recherche ;
  - des lignes compactes, 25 par jeu, puis « voir plus » ;
  - « Remplir la réserve » (`ReservePanel`) et « Nouvelle question » en haut de page.
- **Éditeur de quiz** (`src/components/QuizEditor.tsx`) :
  - « Piocher » : +6 drapeaux, +3 têtes, +1 pour les autres jeux ;
  - sur chaque question : ↻, « Choisir », et **✎ Modifier**, qui va à la question puis revient au quiz sans perdre le brouillon (`sessionStorage`, `src/client/quiz-draft.ts`, durée de vie 2 h) ;
  - un bloc **✎ Créer une question** : après l'enregistrement, retour au quiz avec `?ajout=<id>`, et la question est ajoutée à la fin ;
  - les éditeurs de question reçoivent `returnTo` (validé par `safeReturnTo`) et redirigent avec `afterSavePath`.
- **Garde de sortie** (`src/client/use-leave-guard.ts`) : avertit avant de quitter une question ou un quiz modifié (liens et `beforeunload`). Le bouton « précédent » du navigateur ne peut pas être bloqué.
- **Classement, écran final** : nom et valeur sur une seule ligne, valeur toujours calée à droite, nom tronqué par « … ».

## 5. État de la vérification

- **Fait** :
  - 701 tests verts au dernier lancement ;
  - typage et lint propres.
- **Jamais testé dans un navigateur** :
  - les suggestions de `NameSearch` ;
  - ✎ Modifier et Créer depuis le quiz ;
  - la garde de sortie ;
  - la page de thème regroupée ;
  - l'écran final du classement.

  Le propriétaire teste lui-même : reprends ses retours en priorité.
- **Jamais exécuté en réel** : la copie des photos vers le stockage Supabase (au choix d'une suggestion, avec ↻, pendant la réserve) et les tests d'intégration de la base.

## 6. En attente ou proposé

1. **Photos des pongistes du top 100 sans photo Wikidata** : le propriétaire va fournir des liens, au format `Nom — lien — pays de naissance`.
   - La liste a été produite par le journal de `buildPongistes` (lignes « sans photo »). Les **pièges potentiels**, prioritaires, sont : Finn Luu, Nicholas Lum, Yang Wang, Hwan Bae, Lily Zhang, Liu Yangzi, Zhang Mo, Amy Wang, Jee Minhyung, Yang Xiaoxin et Fu Yu. Il y a aussi une cinquantaine de leurres potentiels, plus Yang Ha-eun, à qui il manque le lieu de naissance.
   - À faire : une liste manuelle « photos fournies » dans `scripts/reference-seeds/pongistes.ts`, que `buildPongistes` utilise quand Wikidata n'a pas de photo. Le joueur doit toujours être dans le top 100 de la semaine.
2. **Recherche Wikidata en direct** quand la base n'a rien : photo, lien et valeur si elle est connue. Proposée, pas encore validée.
3. **Célébrités** dans les résultats « ailleurs dans la base » de la Comparaison et du Classement. Proposé.
4. **Duel orthographe en lignes séparées**, avec ↻ et recherche par mot. Proposé.
5. **Réglages par défaut du générateur** (secondes, nombre d'éléments, vies) à aligner sur le quiz modèle « TREMENDOUS IS LIFE ». L'affichage est garanti identique ; les réglages peuvent différer. Il faut une lecture seule de la base pour comparer, à proposer au propriétaire.
6. **Données à vérifier** :
   - Étoile de la mort : 120 ou 160 km selon les sources ;
   - « Esturgeon » est retiré des records faute d'image ;
   - les photos devenues orphelines dans le stockage après les suppressions.

## 7. Repères

- **Specs et plans** : `docs/superpowers/specs/` et `docs/superpowers/plans/`. La spec générale est `2026-12-03-ledarddor-design.md` ; la génération automatique est décrite dans `2026-12-07-generation-automatique-design.md`.
- **Seeds de données** : `scripts/reference-seeds/` (`records.ts`, `pongistes.ts`, `types.ts`…).
- **Scripts ponctuels sur la base** : écris un fichier temporaire dans `scripts/` (pour que les imports se résolvent), lance-le avec `npx tsx --env-file=.env.local …`, ne fais d'abord qu'une lecture à blanc, puis supprime le fichier.
