# Format Juste Prix : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** le format Juste Prix de bout en bout, sur un nouveau moteur « tour par tour » générique.

**Architecture :**
- **Moteur tour par tour :**
  - la définition de format déclare `turns` ;
  - l'état de partie porte le tour en cours (`round.turn`) et l'historique des propositions (`GameState.guesses`) ;
  - des fonctions pures dans `src/engine/turns.ts` font avancer les tours ;
  - le service applique une proposition dans `commit`, donc de façon atomique grâce au verrou de version.
- **Écrans :** la télé, le téléphone et la télécommande lisent `round.turn` dans l'instantané.

**Tech Stack :** Next.js 16.5, React 19, TypeScript strict, zod 4, Vitest 5. Aucune nouvelle dépendance, aucune migration.

**Spec :** `docs/superpowers/specs/2026-12-04-format-juste-prix-design.md`

## Global Constraints

- **Next.js 16 :**
  - lire `node_modules/next/dist/docs/` avant de toucher une page ou une route ;
  - pas de `export const dynamic` ;
  - les `params` sont des Promise ;
  - `FORMAT_UI` et `PLAYER_ANSWER` sont des registres client, jamais lus depuis un composant serveur.
- **Projet :**
  - aucune nouvelle dépendance, variable d'environnement ou migration ;
  - tests dans `tests/**/*.test.ts`, environnement `node`, fonctions pures uniquement ;
  - texte visible en français.
- **Télé :** lisible à 4 m (48 px minimum), sans défilement avec 6 objets. Animations limitées à `transform`/`opacity` (`tv-fade-in`).
- **Contenu Juste Prix**, exact :
  ```ts
  interface JustePrixItem { id: string; name: string; description?: string; image: string; price: number }
  interface JustePrixContent { items: JustePrixItem[]; seconds: number; source?: string; note?: string }
  ```
  - `id` : 6 caractères `[a-z0-9]`, uniques dans la question ;
  - `items` : de 1 à 6 ;
  - `price` : entier de 0 à 10 000 000 ;
  - `seconds` : entier de 10 à 180 (60 par défaut dans le formulaire) ;
  - `source` : URL http(s) si présente ;
  - `name` et `image` : non vides.
- **Étapes :**
  - `steps = n + 3` ;
  - `turns = { openStep: 1, revealStep: 2 }` ;
  - `total(c)` = somme des `price`.
- **Proposition :**
  - le texte, débarrassé de ses espaces (y compris les espaces insécables), doit être un entier de 0 à 999 999 999 ;
  - sinon, `ValidationError('Prix invalide')`.
  - Le verdict vaut `'plus'` si proposition < total, `'moins'` si proposition > total, et `'exact'` sinon.
- **Ordre des équipes :** au tour `n` de l'élément d'index `i` du quiz, l'équipe jouée est `teams[(i + n) % teams.length]`, avec `teams` triées par position.
- **Vie privée (publicView, liste blanche) :**
  - étapes 0 et 1 : `{ items: [{ id, name, description?, image }] }`, dans l'ordre de saisie, sans aucun prix ;
  - étape 1 + k (k de 1 à n) : en plus, `prices: number[]`, les k premiers prix dans l'ordre de saisie ;
  - étape n + 2 : en plus, `total` et `final: true`.
  - Ni la note ni la source ne sortent jamais.
  - Les verdicts « plus » et « moins » de l'historique sont publics, puisqu'ils font partie du jeu.

## Review Focus

1. **Deux membres de l'équipe envoient en même temps** : une seule proposition est comptée, et le tour passe une seule fois (test du service avec le store mémoire, en Task 1).
2. **Proposition après l'échéance**, ou appel `tick` répété ou précoce : refusée avec `'too_late'`. Le tour ne passe qu'une fois, et jamais avant l'échéance selon l'horloge du serveur (tests en Task 1).
3. **Une équipe qui n'a pas la main** envoie quand même : `'not_your_turn'`, et rien ne change (test en Task 1).
4. **Revenir en arrière puis en avant** sur l'étape 1 après une victoire : la manche reste fermée, l'historique est conservé, et aucun point n'est donné deux fois (test en Task 1).
5. **Joueur qui change d'équipe** pendant que c'est le tour de son ancienne équipe : son téléphone suit la nouvelle équipe (`myTeamId`), et le serveur juge l'équipe actuelle du joueur (revue en Task 2).

---

### Task 1 : Moteur tour par tour, définition et service

**Files :**
- Create : `src/engine/turns.ts`, `src/formats/juste-prix/definition.ts`, `src/formats/juste-prix/Placeholder.tsx` (télé et formulaire provisoires, « Format Juste Prix en construction »)
- Create : `src/app/api/games/[code]/tick/route.ts`
- Modify :
  - `src/engine/types.ts`, `src/engine/reducer.ts`, `src/engine/snapshot.ts` ;
  - `src/formats/types.ts` (`FormatId` reçoit `'juste-prix'`, `TurnConfig`), `src/formats/registry.ts`, `src/formats/ui.tsx` ;
  - `src/server/atelier-input.ts`, `src/server/projection.ts`, `src/server/game-service.ts` ;
  - `src/app/api/host/games/[code]/action/route.ts` (commande `skipTurn`).
- Test : `tests/engine/turns.test.ts`, `tests/formats/juste-prix.test.ts`, `tests/server/turns-service.test.ts` (store mémoire existant, comme les tests de service actuels), `tests/server/atelier-input.test.ts`

**Interfaces (Produces) :**
- `formats/types.ts` :
  ```ts
  type TurnVerdict = 'plus' | 'moins' | 'exact'
  interface TurnConfig<C> { openStep: number; revealStep: number; seconds(c: C): number; parse(text: string): number | null; judge(c: C, value: number): TurnVerdict }
  ```
  `FormatDef.turns?: TurnConfig<C>`.
- `engine/types.ts` :
  - `ItemMeta.turns?: { openStep: number; revealStep: number; seconds: number }` ;
  - `RoundState.turn?: { n: number; deadline: number | null }` ;
  - `GameState.guesses?: Record<string, { teamId: string; value: number }[]>`, indexé par la clé de manche (= l'id de l'élément) ;
  - `HostAction` reçoit `{ type: 'skipTurn' }`, qui ne change que `round.turn` (n + 1, nouvelle échéance) quand la manche tour par tour est ouverte.
- Reducer :
  - une manche `turns` a pour clé l'id de l'élément ;
  - elle est ouverte quand `openStep ≤ step < revealStep` et que la clé n'est pas dans `closedKeys`. Elle est alors `{ status: 'open', turn: { n, deadline } }`, en gardant `n` et `deadline` si la manche courante a la même clé, sinon `{ n: 0, deadline: now + seconds*1000 }` ;
  - autrement, elle est fermée, avec `turn: { n: <n courant ou 0>, deadline: null }`.
- `engine/turns.ts` (pures) :
  - `turnTeamId(teamIds: string[], itemIndex: number, n: number): string` ;
  - `applyGuess(s: GameState, key: string, teamId: string, value: number, verdict: TurnVerdict, now: number, seconds: number): GameState` ajoute à `guesses[key]`. Sur `'exact'`, il ferme la manche (`status: 'closed'`, `deadline: null`). Sinon, il passe à `n + 1` avec `deadline = now + seconds*1000` ;
  - `expireTurn(s: GameState, now: number, seconds: number): GameState` passe au tour suivant seulement si la manche tour par tour est ouverte et que `now > deadline`. Sinon, il renvoie `s` inchangé (même référence).
- Instantané :
  ```ts
  round.turn = { teamId: string | null; deadline: number | null; history: { teamId: string; value: number; verdict: TurnVerdict }[] }
  ```
  - `teamId` vaut `null` quand la manche est fermée ;
  - présent pour toute manche tour par tour ;
  - `history` est calculé avec `judge`.
- `PlayerSnapshot` : rien de nouveau, `me.teamId` existe déjà.
- Service :
  - `AnswerResult` reçoit `'not_your_turn'` ;
  - `submitAnswer`, pour une manche `turns`, lit la proposition avec `parse` (sinon `ValidationError('Prix invalide')`), puis, dans `commit` :
    - relit l'état ;
    - renvoie `'closed'` si la manche n'est plus ouverte ;
    - renvoie `'too_late'` si `now > deadline`, après avoir appliqué `expireTurn` ;
    - renvoie `'not_your_turn'` si l'équipe du joueur n'est pas `turnTeamId(...)` ;
    - sinon applique `applyGuess`.
  - Sur `'exact'`, après le commit : `claimWin` puis `addScoreEvent` (barème de la question), comme `winRound`. Le résultat est `'won'`.
  - Sinon le résultat est `'recorded'`. Ajouter aussi une tentative (`insertAttempt`, `accepted` = exact), pour le fil de la télécommande.
  - `tickGame(d, code): Promise<boolean>` applique `expireTurn` dans `commit` sans écrire si rien ne change (renvoie `false`).
- `src/app/api/games/[code]/tick/route.ts` : `POST`, public, sans corps. Il renvoie `{ advanced: boolean }`.
- `juste-prix: FormatDef<JustePrixContent>` :
  - `label` : `'Juste Prix'` ;
  - `hostView(c)` : `answer` = une ligne par objet (`"Vélo — 1 234 €"`), puis `"Total : 5 678 €"`. `notes` = la note, puis la source ;
  - `summary` : `` `${noms joints par ', '} (${n} objets)` ``.

- [ ] **Step 1 : écrire les tests qui échouent.**
  - **Schéma :** accepte 1 objet valide. Refuse 0 ou 7 objets, des `id` en double, un prix négatif, décimal ou supérieur à 10 000 000, `seconds` à 9 ou 181, et une `source` en `ftp:`.
  - **parse :** `'1 234'` donne 1234, et `'1 234'` avec une espace insécable aussi. `'12,5'`, `'-3'`, `'abc'`, `''` et `'1000000000'` donnent `null`.
  - **judge :** les trois verdicts.
  - **publicView :**
    - étapes 0 et 1 sans aucune clé `prices` ni `total`, et chaque objet a exactement `{id, name, image}` (plus `description` si présente) ;
    - étape 2 : `prices` à 1 élément ;
    - étape n + 2 : `total` et `final: true` ;
    - le JSON ne contient jamais la note ni la source.
  - **Pas :** `steps` vaut n + 3, `turns` vaut `{ openStep: 1, revealStep: 2 }`.
  - **turnTeamId :** rotation, et décalage selon `itemIndex`.
  - **applyGuess :** une proposition fausse fait passer au tour suivant avec une nouvelle échéance. Une proposition exacte ferme la manche. L'historique s'accumule.
  - **expireTurn :** rien avant l'échéance (même référence). Passe une seule fois après. Rien si la manche est fermée.
  - **Reducer :** entrer à l'étape 1 ouvre `{ n: 0, deadline: now + s*1000 }`. `skipTurn` donne n + 1. Une clé dans `closedKeys` donne une manche fermée. Après une victoire, prev puis next garde la manche fermée et `guesses` intact.
  - **Service (store mémoire) :**
    - deux propositions concurrentes de la même équipe (`Promise.all`) donnent une seule entrée dans l'historique et `n = 1` ;
    - une équipe qui n'a pas la main reçoit `'not_your_turn'` ;
    - une proposition exacte donne `'won'`, avec un seul événement de score ;
    - une proposition après l'échéance donne `'too_late'` (horloge simulée ou échéance passée injectée dans l'état) ;
    - `tickGame` avant l'échéance renvoie `false`.
  - **Validation :** `SaveQuestionInput` accepte `format: 'juste-prix'`.
- [ ] **Step 2 : lancer les tests.** Attendu : ÉCHEC.
- [ ] **Step 3 : implémenter.** Brancher le registre, l'énumération, `buildMetas`, l'instantané et l'entrée provisoire de `FORMAT_UI`.
- [ ] **Step 4 : lancer** `npx tsc --noEmit && npm run lint && npm test`. Attendu : tout passe.
- [ ] **Step 5 : commit** : `feat(juste-prix): moteur tour par tour et définition du format`

### Task 2 : Télé, téléphone et télécommande

**Files :**
- Create : `src/formats/juste-prix/ScreenView.tsx`, `src/formats/juste-prix/PlayerAnswer.tsx`
- Modify :
  - `src/formats/ui.tsx`, `src/formats/player-ui.tsx` (`PLAYER_ANSWER['juste-prix']`) ;
  - `src/formats/types.ts` (`PlayerAnswerProps.myTeamId: string`) ;
  - `src/app/jouer/[code]/play.tsx` : passe `myTeamId`, gère les messages `not_your_turn` (« Ce n'est pas le tour de ton équipe. ») et `too_late` (« Temps écoulé ! »), et n'affiche pas le champ de rapidité pour une manche `turn` ;
  - la page télé (`src/app/ecran/...`) et la télécommande (`src/app/animer/...`) : appel de `tick` à l'échéance, et bouton « Passer le tour ».
- Test : `tests/formats/juste-prix-view.test.ts`, pour les helpers purs extraits (par exemple le libellé du verdict ou le prochain appel `tick`).

**Interfaces :**
- Consumes :
  - `round.turn` de Task 1 ;
  - `Countdown`/`useRemaining` (`src/components/Countdown.tsx`), avec l'horloge serveur (`src/client/clock`) ;
  - `formatDisplayNumber` (`src/formats/comparaison/parse-number.ts`) ;
  - `TeamView`.
- **Tick :**
  - quand `round.turn.deadline` est dépassée selon l'horloge serveur estimée, la télé et la télécommande appellent `POST /api/games/[code]/tick` ;
  - elles réessaient toutes les 2 s tant que l'instantané montre la même échéance dépassée ;
  - jamais plus d'un appel en vol par client.

**Télé :**
- **Étape 0 :** la grille des objets (image, nom, description) et « Trouvez le prix total ! ».
- **Étape 1 :**
  - la grille en plus petit ;
  - l'équipe qui a la main, à sa couleur, avec le compte à rebours ;
  - la dernière proposition en très grand, avec « C'est plus ! » ou « C'est moins ! » ;
  - l'historique (équipe, montant, ↑/↓) ;
  - quand la manche est gagnée : « L'équipe X a trouvé : 5 678 € ! ».
- **Étapes 2 à n + 1 :** les prix apparaissent sous chaque objet (`tv-fade-in` sur le dernier).
- **Étape n + 2 :** le total en très grand, et l'équipe gagnante ou « Personne n'a trouvé ».

**Téléphone :**
- **Si `round.turn.teamId === myTeamId` :**
  - un champ `inputMode="numeric"` et le bouton « Proposer » ;
  - puis « Confirmer 1 234 € ? » avec les boutons « Confirmer » et « Modifier ».
- **Sinon :** « Au tour de l'équipe X ».
- **Toujours :** le compte à rebours et les 5 dernières propositions avec leur verdict.
- **Erreurs :** messages en français. Après un envoi réussi, le champ se vide.

**Télécommande :**
- le bouton « Passer le tour » (`skipTurn`) quand la manche tour par tour est ouverte ;
- l'historique ;
- le total, déjà présent dans `hostView`.

- [ ] **Step 1 : écrire les tests des helpers purs.**
- [ ] **Step 2 : implémenter.**
- [ ] **Step 3 : lancer** `npx tsc --noEmit && npm run lint && npm test && npm run build`. Attendu : tout passe.
- [ ] **Step 4 : commit** : `feat(juste-prix): écran télé, téléphone et télécommande`

### Task 3 : Atelier Juste Prix

**Files :**
- Create : `src/formats/juste-prix/EditorForm.tsx` (`EditorProps`), `src/formats/juste-prix/Preview.tsx`
- Delete : `src/formats/juste-prix/Placeholder.tsx`
- Modify : `src/formats/ui.tsx`, `README.md` (« Formats disponibles : Swap Face, Drapeaux, Comparaison, Classement, Juste Prix »)

**Formulaire :**
- **Champs :**
  - de 1 à 6 objets, avec 3 objets vides au départ. Chaque objet a :
    - un `id` généré (6 caractères `[a-z0-9]`, unique) ;
    - un nom ;
    - une description facultative ;
    - un prix (`parseNumber` : il doit être entier, et l'espace ou l'espace insécable sont acceptés comme séparateur de milliers) ;
    - une image (`ImageSourcePicker` et la recherche Wikimedia, comme `src/formats/classement/EditorForm.tsx`, avec une clé stable par `id`).
  - durée par tour (60 par défaut), source, note, points, aperçu, et le bouton « Enregistrer la question » ;
  - le total calculé s'affiche en direct.
- **Comportement :**
  - `noValidate` ;
  - erreurs en français ;
  - l'enregistrement est bloqué pendant l'envoi d'une image.

**Aperçu :** les étapes 0, 2 et n + 2, avec un faux `round` dont l'historique est vide.

- [ ] **Step 1 : implémenter.**
- [ ] **Step 2 : lancer** `npx tsc --noEmit && npm run lint && npm test && npm run build`. Attendu : tout passe.
- [ ] **Step 3 : commit** : `feat(juste-prix): formulaire de l'atelier`
