# Réponses par équipe et format Comparaison : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** ajouter au moteur un second type de manche, la **réponse par équipe** (compte à rebours serveur, dernière réponse de l'équipe, points par équipe à la révélation), puis le format **Comparaison** (choix A/B, paire par paire).

**Architecture :**
- **Format :** un format peut décrire des manches « équipe » (`FormatDef.team`).
- **Moteur :** le réducteur ouvre et ferme ces manches selon l'étape, et garde dans l'état l'heure de fin (`deadline`) et la liste des manches déjà notées (`scored`).
- **Service :** il enregistre les réponses comme tentatives et attribue les points une seule fois, quand une manche est notée.
- **Instantanés :** ils exposent l'heure de fin, les équipes qui ont répondu, puis les résultats. Le téléphone reçoit en plus la réponse de son équipe.
- **Téléphone :** un registre client associe à chaque format son composant de réponse.

**Tech Stack :** Next.js 16.5, React 19, TypeScript strict, zod 4, Vitest 5. Aucune nouvelle dépendance, aucune migration de base.

**Spec :** `docs/superpowers/specs/2026-12-04-reponses-equipe-comparaison-design.md` (mécanique : `docs/superpowers/specs/2026-12-03-ledarddor-design.md` §9.5)

**Prérequis :** le branchement multi-format (`FORMAT_UI`, `isFormatId`, `summary`, `ScreenViewProps`/`EditorProps`) du plan `2026-12-04-format-drapeaux.md` est fusionné.

## Global Constraints

- **Code et tests**
  - Next.js 16 : lire le guide pertinent sous `node_modules/next/dist/docs/` avant d'écrire une page ou une route. Pas de `export const dynamic`.
  - Aucune nouvelle dépendance, aucune nouvelle variable d'environnement, **aucune migration**.
  - Tests dans `tests/**/*.test.ts`, environnement `node`. Le moteur et le service se testent avec `MemoryGameStore` et `RecordingBroadcaster`.
- **Compatibilité**
  - Les champs ajoutés à l'état (`RoundState.team`, `GameState.scored`) sont **facultatifs** : un état enregistré sans eux reste valide.
  - Une manche de rapidité ne porte jamais `team`, et les tests existants du réducteur doivent passer sans modification.
- **Manches équipe**
  - Clé d'une manche : `` `${itemId}#${index}` ``.
  - Durée de vote : entre 5 et 120 s, 20 s par défaut.
  - L'heure de fin est fixée par le serveur : `deadline = now + seconds * 1000`, en millisecondes depuis l'époque.
  - Une réponse reçue après `deadline` vaut `too_late`.
  - La réponse d'une équipe est sa tentative la plus récente pour la clé de la manche.
  - Points d'une équipe : `format.team.score(content, index, réponse) * question.points`. Ils sont attribués **une seule fois**, quand la clé entre dans `scored`. Un retour arrière ne retire rien : l'animateur corrige à la main.
- **Vie privée**
  - Avant la révélation, ni la télé ni les téléphones ne reçoivent les réponses des autres équipes, seulement la liste des équipes qui ont répondu.
  - Avant la révélation, la télé ne reçoit jamais les valeurs ni le gagnant d'une paire.
- **Interface**
  - Texte visible en français. Télé lisible à 4 m (48 px minimum). N'animer que `transform`/`opacity`.

## Review Focus

1. **Revenir en arrière après la révélation, puis avancer de nouveau** : aucun point en double, et la manche reste fermée (pas de nouveau vote). Test en Task 3.
2. **Une équipe qui ne répond pas** : elle ne marque rien et rien ne plante. Les résultats affichent « pas de réponse ». Test en Task 3.
3. **Une réponse envoyée après l'heure de fin, ou une réponse invalide (« C »)** : `too_late`, ou une erreur de validation, sans rien enregistrer. Test en Task 3.
4. **Deux paires de valeurs égales** : les deux choix sont justes. Test en Task 2.
5. **Un joueur qui change d'équipe en pleine manche** : il voit la réponse de sa nouvelle équipe. C'est couvert par le calcul de `myTeamAnswer` à partir de l'équipe actuelle du joueur. Test en Task 3.

---

### Task 1 : Moteur, manches équipe dans le réducteur

**Files :**
- Modify : `src/engine/types.ts`
- Modify : `src/engine/reducer.ts`
- Test : `tests/engine/reducer.test.ts` (ajouts uniquement)

**Interfaces :**
- Produces :
  - `ItemMeta.team?: { rounds: { openStep: number; revealStep: number }[]; seconds: number }`
  - `RoundState.team?: { index: number; deadline: number | null; revealed: boolean }`
  - `GameState.scored?: string[]`
  - `reduceHost(s, a, items, closedKeys, now = Date.now())` : `closedKeys` remplace `wonKeys`. Ce sont les manches gagnées (rapidité), auxquelles s'ajoutent `s.scored`, que le réducteur ajoute lui-même.
- **Règles pour un élément qui a `team`.** Pour l'étape `step` :
  - si une manche `i` vérifie `openStep ≤ step < revealStep`, alors la manche est `{ key: id#i, status, team: { index: i, deadline, revealed: false } }` ;
    - si `id#i` fait partie de `scored`, alors `status = 'closed'` et `deadline = null` ;
    - sinon, `status = 'open'`. `deadline` reprend la valeur de la manche courante si elle a la même clé, et vaut `now + seconds * 1000` dans le cas contraire ;
  - si une manche `i` vérifie `revealStep ≤ step < openStep(i+1)` (ou la fin), alors la manche est `{ key: id#i, status: 'closed', team: { index: i, deadline: null, revealed: true } }`. De plus, `id#i` est ajouté à `scored` s'il n'y est pas déjà ;
  - sinon, il n'y a pas de manche (`null`).
- `applyWin` ne change pas ; il reste réservé aux manches de rapidité.

- [ ] **Step 1 : écrire les tests qui échouent**, avec un élément `{ id:'c', kind:'question', steps:5, team:{ rounds:[{openStep:1,revealStep:2},{openStep:3,revealStep:4}], seconds:20 } }`.
  - À l'étape 0 : `round` vaut `null`.
  - À l'étape 1 avec `now = 1000` : `round` vaut `{ key:'c#0', status:'open', team:{ index:0, deadline:21000, revealed:false } }`.
  - Un `toggleScores` à `now = 5000` garde `deadline: 21000`.
  - À l'étape 2 : `round` vaut `{ key:'c#0', status:'closed', team:{ index:0, deadline:null, revealed:true } }` et `scored` vaut `['c#0']`.
  - En revenant à l'étape 1 (`prev`) : `status` vaut `'closed'`, `revealed` vaut `false` et `scored` vaut toujours `['c#0']`.
  - À l'étape 3 : `round.key` vaut `'c#1'` avec le statut `open`.
  - Un état ancien sans `scored` reste accepté.
- [ ] **Step 2 : lancer** `npx vitest run tests/engine/reducer.test.ts`. Attendu : ÉCHEC sur les nouveaux tests, SUCCÈS sur les anciens.
- [ ] **Step 3 : implémenter.** Mettre à jour l'appel dans `src/server/game-service.ts`, qui passe `Date.now()`, et l'ensemble des clés fermées (manches gagnées et `cur.state.scored`), pour que `tsc` passe.
- [ ] **Step 4 : lancer** `npm test && npx tsc --noEmit`. Attendu : tout passe.
- [ ] **Step 5 : commit** : `feat(moteur): manches de réponse par équipe`

### Task 2 : Contrat de format « team » et définition Comparaison

**Files :**
- Modify : `src/formats/types.ts`, en ajoutant `TeamConfig<C>` et `FormatDef.team?`. `FormatId` reçoit `'comparaison'`.
- Modify : `src/server/projection.ts`, où `buildMetas` remplit `meta.team` à partir de `f.team` (`rounds(content)`, `seconds(content)`).
- Create : `src/formats/comparaison/definition.ts`
- Modify : `src/formats/registry.ts`, pour enregistrer le format.
- Modify : `src/server/atelier-input.ts`, pour l'énumération des formats.
- Test : `tests/formats/comparaison.test.ts`, `tests/server/atelier-input.test.ts`

**Interfaces :**
- Produces :
  - `TeamConfig<C>` :

    ```ts
    {
      rounds(c: C): { openStep: number; revealStep: number }[]
      seconds(c: C): number
      isValid(c: C, index: number, text: string): boolean
      score(c: C, index: number, text: string): number
    }
    ```

  - `ComparaisonItem = { name: string; image: string; value: number; source: string }`
  - `ComparaisonContent` :

    ```ts
    { prompt: string; direction: 'max' | 'min'; unit: string; seconds: number; pairs: { a: ComparaisonItem; b: ComparaisonItem }[]; note?: string }
    ```

    - `pairs` : de 1 à 10 éléments ;
    - `seconds` : entier de 5 à 120 ;
    - `value` : nombre fini ;
    - `source` : URL http(s) ;
    - `name`, `image` et `prompt` : non vides.
  - `export function pairWinner(c: ComparaisonContent, i: number): 'A' | 'B' | 'both'`
  - **Définition `comparaison`** : `id: 'comparaison'`, `label: 'Comparaison'`, `steps = 1 + 2 * pairs.length`.
    - Le type `FormatDef.steps` devient `steps: number | ((c: C) => number)`. `buildMetas` et `projection` le résolvent, et le Swap Face et Drapeaux restent des nombres.
    - `team.rounds` = `pairs.map((_, i) => ({ openStep: 1 + 2 * i, revealStep: 2 + 2 * i }))`.
    - `team.isValid` : `text` vaut `'A'` ou `'B'`.
    - `team.score` : 1 si `text === pairWinner` ou si le gagnant vaut `'both'`, 0 sinon.
  - **`publicView`**, en liste blanche :
    - étape 0 : `{ prompt }` ;
    - étape `1 + 2i` : `{ prompt, pairIndex: i, pairCount, a: { name, image }, b: { name, image } }` ;
    - étape `2 + 2i` : la même chose, plus `unit`, `a.value`, `b.value` et `winner: pairWinner(c, i)`.
  - **`hostView`** :
    - `answer` : une ligne par paire, par exemple `"1. A — Tour Eiffel 330 m / Big Ben 96 m"` ;
    - `notes` : la note puis les sources, une par ligne.
  - **`summary`** : `` `${prompt} (${n} paire${n > 1 ? 's' : ''})` ``.

- [ ] **Step 1 : écrire les tests qui échouent**
  - **Schéma :** il accepte un contenu valide de 2 paires. Il refuse 0 ou 11 paires, `seconds: 4`, `seconds: 121`, `value: NaN`, et `source: 'ftp://x'`.
  - **`pairWinner` :**
    - en `max` avec 330 contre 96 : `'A'` ;
    - en `min` avec les mêmes valeurs : `'B'` ;
    - avec des valeurs égales : `'both'`.
  - **`team.score` :** avec des valeurs égales, `'A'` et `'B'` valent tous deux 1.
  - **`team.isValid` :** `'C'` et `''` sont refusés.
  - **Liste blanche :**
    - à l'étape 1, `a` contient exactement `{ name, image }` et la vue n'a aucune clé `winner` ni `unit` ;
    - à l'étape 2, on trouve `a.value`, `unit` et `winner`.
  - **Manches :** `rounds()` d'un contenu à 2 paires vaut `[{openStep:1,revealStep:2},{openStep:3,revealStep:4}]`.
  - **Métadonnées :** `buildMetas` produit `steps: 5` et `team.seconds` pour une question Comparaison.
  - **Validation :** `SaveQuestionInput` accepte `format: 'comparaison'`.
- [ ] **Step 2 : lancer** les tests. Attendu : ÉCHEC.
- [ ] **Step 3 : implémenter**, et corriger chaque usage de `f.steps` signalé par `tsc`.
- [ ] **Step 4 : lancer** `npm test && npx tsc --noEmit`. Attendu : tout passe.
- [ ] **Step 5 : commit** : `feat(comparaison): définition du format et contrat team`

### Task 3 : Service, réponses d'équipe, points et instantanés

**Files :**
- Modify : `src/server/game-service.ts`
- Modify : `src/server/projection.ts`
- Modify : `src/engine/snapshot.ts`
- Test : `tests/server/game-service.test.ts` (ajouts : un quiz `title → comparaison(2 paires) → scores`)

**Interfaces :**
- Produces :
  - **`AnswerResult`** reçoit `'recorded'`.
  - **`submitAnswer`**, quand `s.round.team` existe :
    - manche fermée : `'closed'` ;
    - `Date.now() > deadline` : `'too_late'` ;
    - `format.team.isValid` faux : `ValidationError('Réponse invalide')` ;
    - sinon : `insertAttempt({ accepted: false })`, puis diffusion (`touch`), puis `'recorded'`.
  - **`commit`** renvoie `{ before: GameState; after: GameState }`.
  - **`hostAction`** : pour chaque clé présente dans `after.scored` mais absente de `before.scored`, attribuer les points. Pour chaque équipe, la tentative la plus récente pour cette clé donne `points = score * question.points`. Si `points > 0`, appeler `addScoreEvent({ reason: 'round', roundKey: key })`, puis `touch`.
  - **`PublicSnapshot.current.round`** reçoit `team?: { deadline: number | null; answered: string[]; results: null | { teamId: string; answer: string | null; correct: boolean }[] }`.
    - `answered` : les ids des équipes qui ont au moins une tentative pour la clé ;
    - `results` : non nul seulement si `revealed`. Il contient une entrée par équipe, avec `answer: null` si l'équipe n'a pas répondu.
  - **`PlayerSnapshot.myTeamAnswer: string | null`** : la tentative la plus récente de l'**équipe actuelle** du joueur pour la manche équipe en cours, ou `null`.
  - **Tentatives :** lister au plus 500 tentatives par clé, et garder la plus récente par équipe.

- [ ] **Step 1 : écrire les tests qui échouent.** Utiliser `vi.useFakeTimers()` / `vi.setSystemTime` pour l'heure.
  - **Réponses :**
    - à l'ouverture de la paire 0, a1 envoie `'B'` puis a2 envoie `'A'` : la réponse de l'équipe A est `'A'` ;
    - b1 envoie `'C'` : rejet, sans tentative enregistrée.
  - **Heure de fin :** après `deadline + 1`, b1 obtient `'too_late'`.
  - **Instantanés pendant la manche :**
    - le public a `answered` égal à `[teamA]` et `results: null`, et aucune réponse n'y apparaît ;
    - `myTeamAnswer` vaut `'A'` pour a1 et `null` pour b1.
  - **Révélation (`next`) :** l'équipe A marque `points` si A gagne la paire, l'équipe B marque 0. `results` contient l'équipe B avec `answer: null`.
  - **Pas de double comptage :** `prev` puis `next` ne change aucun score, et une réponse envoyée après `prev` vaut `'closed'`.
  - **Changement d'équipe :** un joueur de l'équipe B passé dans l'équipe A voit la réponse de l'équipe A.
- [ ] **Step 2 : lancer** `npx vitest run tests/server/game-service.test.ts`. Attendu : ÉCHEC sur les nouveaux tests.
- [ ] **Step 3 : implémenter.**
- [ ] **Step 4 : lancer** `npm test && npx tsc --noEmit`. Attendu : tout passe.
- [ ] **Step 5 : commit** : `feat(moteur): réponses d'équipe, points à la révélation et instantanés`

### Task 4 : Interface Comparaison (télé, téléphone, compte à rebours)

**Files :**
- Create : `src/components/Countdown.tsx` (`'use client'`) : `Countdown({ deadline }: { deadline: number | null })`. Il affiche les secondes restantes, arrondies au supérieur, puis « Temps écoulé ! ». Il se met à jour environ 4 fois par seconde et est nettoyé au démontage.
- Create : `src/formats/comparaison/ScreenView.tsx`. Ses props sont `ScreenViewProps`, avec `round` qui contient `team`.
  - **Étape 0 :** la consigne en très grand.
  - **Étape de vote :**
    - les deux cartes A et B (image `object-cover`, carré, nom en 48 px ou plus) ;
    - « Paire i / n » ;
    - le `Countdown` ;
    - la pastille de chaque équipe de `answered` (couleur et nom), sans indiquer leur choix.
  - **Étape de révélation :**
    - la valeur et l'unité sous chaque carte ;
    - la carte gagnante entourée d'or (`#B8864B`) ;
    - sous chaque carte, les équipes qui l'ont choisie, avec ✓ ou ✗ ;
    - « Pas de réponse » pour les autres.
- Create : `src/formats/comparaison/PlayerAnswer.tsx`. Props :

  ```ts
  { view: PublicItemView; round: NonNullable<PublicSnapshot['current']>['round']; myTeamAnswer: string | null; onAnswer: (text: string) => Promise<void> }
  ```

  - deux gros boutons, « A · {nom} » et « B · {nom} » ;
  - le choix de l'équipe est mis en évidence (bordure or), avec la mention « Choix de ton équipe » ;
  - un `Countdown` ;
  - les boutons sont désactivés quand la manche est fermée ou que le temps est écoulé.
- Create : `src/formats/player-ui.tsx` (`'use client'`) : `PLAYER_ANSWER: Partial<Record<FormatId, ComponentType<PlayerAnswerProps>>>`. Exporter `PlayerAnswerProps` depuis `src/formats/types.ts`.
- Modify : `src/app/jouer/[code]/play.tsx`. Si la manche courante a `team` et que `PLAYER_ANSWER[format]` existe, afficher ce composant. Son `onAnswer` passe par l'envoi existant (même route `/answer`). Sinon, garder le champ texte actuel. Un résultat `'recorded'` n'affiche aucun message d'erreur.
- Modify : `src/formats/ui.tsx`, où l'affichage télé est déclaré. L'éditeur provisoire est celui de la Task 5.

- [ ] **Step 1 : implémenter.**
- [ ] **Step 2 : lancer** `npx tsc --noEmit && npm run lint && npm test`. Attendu : tout passe.
- [ ] **Step 3 : commit** : `feat(comparaison): écran télé, réponse téléphone et compte à rebours`

### Task 5 : Atelier Comparaison (formulaire et aperçu)

**Files :**
- Create : `src/formats/comparaison/EditorForm.tsx`, avec les props `EditorProps`. Champs :
  - consigne, avec un texte d'exemple « Lequel est le plus grand ? » ;
  - sens : « le plus grand gagne » ou « le plus petit gagne » ;
  - unité ;
  - durée du vote en secondes ;
  - liste des paires : ajouter, retirer, monter, descendre, 10 au plus. Chaque élément a un nom, une valeur (champ numérique, virgule française acceptée), un lien source et une image (`ImageSourcePicker`, puis `uploadImage`, avec aperçu `mediaUrl`) ;
  - note, points, aperçu, erreurs et bouton « Enregistrer la question ».

  La validation et l'enregistrement suivent les formulaires existants (`validateQuestionContent('comparaison', …)`, puis `saveQuestion`).
- Create : `src/formats/comparaison/Preview.tsx` : il montre l'étape 0, puis le vote et la révélation de la première paire, avec un faux `round` (aucune équipe).
- Modify : `src/formats/ui.tsx`, pour brancher `EditorForm`.
- Modify : `README.md`, pour la liste des formats.

- [ ] **Step 1 : implémenter.**
- [ ] **Step 2 : lancer** `npx tsc --noEmit && npm run lint && npm test && npm run build`. Attendu : tout passe.
- [ ] **Step 3 : commit** : `feat(comparaison): formulaire de l'atelier`
