# Format Duel : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** le format Duel (orthographe, calcul, grille de visages) de bout en bout. Les points sont validés par l'animateur, les vies sont tenues par équipe, et la dernière équipe debout gagne.

**Architecture :**
- **Historique et état dérivé :** l'état de partie ne garde que l'historique des jugements de chaque manche (`GameState.duels`). Une fonction pure, `duelStatus`, en déduit les vies, l'équipe dont c'est le tour, l'item courant, les visages cités, le gagnant et l'épuisement des items. « Annuler » retire donc simplement le dernier jugement.
- **Commandes :** l'animateur juge par deux commandes, `duelJudge` et `duelUndo`. Le service les applique dans `commit`, ce qui les rend atomiques.

**Tech Stack :** Next.js 16.5, React 19, TypeScript strict, zod 4, Vitest 5. Aucune nouvelle dépendance, aucune migration.

**Spec :** `docs/superpowers/specs/2026-12-04-format-duel-design.md`

## Global Constraints

- **Next.js 16 :**
  - lire `node_modules/next/dist/docs/` avant de toucher une page ou une route ;
  - pas de `export const dynamic` ;
  - les `params` sont des Promise ;
  - `FORMAT_UI` et `PLAYER_ANSWER` sont des registres client.
- **Projet :**
  - aucune nouvelle dépendance, variable d'environnement ou migration ;
  - tests dans `tests/**/*.test.ts` (environnement `node`), sur des fonctions pures et sur le service avec le store mémoire ;
  - texte visible en français.
- **Lancer les tests depuis PowerShell**, ou depuis bash avec un chemin en « c:/ » minuscule : Vitest casse si la lettre de lecteur est « C: ».
- **Télé :** lisible à 4 m (48 px minimum), sans défilement, une grille de 30 visages au plus. Les animations se limitent à `transform`/`opacity`.
- **Contenu Duel**, exact :
  ```ts
  type DuelContent =
    | { variant: 'orthographe'; lives: number; words: string[]; note?: string }
    | { variant: 'calcul'; lives: number; calcs: { q: string; a: string }[]; note?: string }
    | { variant: 'visages'; lives: number; faces: { name: string; image: string }[]; seconds: number; note?: string }
  ```
  - `lives` : entier de 1 à 5 ;
  - `words` et `calcs` : de 1 à 60 éléments, chaque texte non vide (après trim) et de 60 caractères au plus ;
  - `faces` : de 4 à 30 éléments, avec `name` et `image` non vides ;
  - `seconds` : entier de 10 à 120.
- **Étapes :**
  - orthographe et calcul : 3 étapes, `playStep = 1`, `resultStep = 2` ;
  - visages : 4 étapes (0 présentation, 1 mémorisation), `playStep = 2`, `resultStep = 3`.
- **Règles (`duelStatus`) :**
  - l'ordre des équipes est celui de leurs positions, et la première à jouer est `index de l'élément mod nombre d'équipes` ;
  - après chaque jugement, le tour passe à l'équipe suivante qui a encore des vies ;
  - un ❌ retire 1 vie à l'équipe jugée, et une équipe à 0 vie est éliminée ;
  - le gagnant est la seule équipe encore en vie (il n'existe que s'il y a au moins 2 équipes au départ) ;
  - orthographe et calcul : l'item du k-ième jugement (en comptant à partir de 0) est `items[k]`. Les items sont épuisés quand k atteint leur nombre ;
  - visages : un ✅ porte l'index d'un visage, qui doit être non cité. Un ❌ ne porte pas d'index.
- **Vie privée (publicView, liste blanche) :**
  - orthographe et calcul : à toutes les étapes, `{ variant, lives, count }` seulement, sans aucun mot ni calcul ;
  - visages :
    - étape 0 : `{ variant, lives, count, seconds }` ;
    - étape 1 : en plus, `faces: { image }[]` (sans noms) ;
    - étape 3 : `faces: { image, name }[]` ;
    - étape 2 : rien de plus.
  - L'instantané public n'expose que les items **déjà jugés** (texte révélé) et les visages **déjà cités**.
  - L'item courant n'apparaît que dans l'instantané de l'animateur.

## Review Focus

1. **Annuler** : retirer le dernier jugement restaure exactement les vies, le tour, l'item et les visages cités. C'est refusé une fois qu'il y a un gagnant (tests de `duelStatus` et du service, Task 1).
2. **Double appui sur ✅** pendant que l'instantané n'est pas encore arrivé : deux jugements seraient enregistrés. Une commande porte donc `expected` (le nombre de jugements que l'animateur voyait), et le service ignore une commande périmée (test du service, Task 1).
3. **3 ou 4 équipes avec éliminations** : une équipe éliminée ne rejoue plus, et la dernière debout gagne avec un seul événement de score (tests, Task 1).
4. **Revenir en arrière** depuis l'étape de résultat : le duel ne se rouvre pas, l'historique est conservé et aucun point n'est doublé (test du reducer, Task 1).
5. **Fuite** : à aucune étape, le JSON public ne contient le mot ou le calcul en cours, ni un nom de visage non cité (test de `publicView` et de l'instantané, Task 1).

---

### Task 1 : Moteur Duel, définition et service

**Files :**
- Create : `src/engine/duel.ts`, `src/formats/duel/definition.ts`, `src/formats/duel/Placeholder.tsx` (télé et formulaire provisoires)
- Modify :
  - `src/engine/types.ts`, `src/engine/reducer.ts`, `src/engine/snapshot.ts` ;
  - `src/formats/types.ts` (`FormatId` reçoit `'duel'`, `DuelConfig`), `src/formats/registry.ts`, `src/formats/ui.tsx` ;
  - `src/server/atelier-input.ts`, `src/server/projection.ts`, `src/server/game-service.ts` ;
  - `src/app/api/host/games/[code]/action/route.ts`.
- Test : `tests/engine/duel.test.ts`, `tests/formats/duel.test.ts`, `tests/server/duel-service.test.ts`, `tests/server/atelier-input.test.ts`

**Interfaces (Produces) :**
- `formats/types.ts` :
  ```ts
  interface DuelConfig<C> {
    playStep(c: C): number; resultStep(c: C): number; lives(c: C): number
    kind(c: C): 'list' | 'faces'; itemCount(c: C): number
    reveal(c: C, index: number): { text: string; image?: string }  // public, après jugement
    prompt(c: C, index: number): string                             // animateur seulement
  }
  ```
  `FormatDef.duel?: DuelConfig<C>`.
  - `reveal` : le mot ; `"7 × 8 = 56"` ; ou le nom du visage avec son image.
  - `prompt` : le mot, `"7 × 8 → 56"`, ou le nom.
- `engine/types.ts` :
  - `ItemMeta.duel?: { playStep: number; resultStep: number }` ;
  - `GameState.duels?: Record<string, { ok: boolean; face?: number }[]>` (clé = l'id de l'élément) ;
  - `GameState.stepStartedAt?: number`, posé par `moveTo` à chaque déplacement (`now`), et exposé dans l'instantané sous `current.stepStartedAt` (sert au compte à rebours de mémorisation).
- Reducer :
  - une manche duel a pour clé l'id de l'élément ;
  - elle est ouverte si `playStep ≤ step < resultStep` et que la clé n'est pas fermée ;
  - elle est fermée au-delà, et atteindre `step ≥ resultStep` ajoute la clé à `scored` (fermeture définitive) ;
  - elle n'a pas de manche avant `playStep`.
- `engine/duel.ts` (pures) :
  ```ts
  interface DuelStatus { lives: Record<string, number>; alive: string[]; turnTeamId: string | null; nextItem: number | null; cited: number[]; winnerTeamId: string | null; exhausted: boolean }
  duelStatus(teamIds: string[], itemIndex: number, lives: number, kind: 'list'|'faces', itemCount: number, history: {ok:boolean; face?:number}[]): DuelStatus
  canJudge(status, kind, j: { ok: boolean; face?: number }, itemCount): boolean
  ```
  - `nextItem` est l'index de l'item à soumettre (liste), ou `null` pour les visages et quand les items sont épuisés ;
  - `canJudge` est faux s'il y a un gagnant, si les items sont épuisés (liste), si une liste reçoit un `face`, ou si un visage déjà cité ou hors bornes est proposé en ✅.
- `HostCommand` : `{ type: 'duelJudge'; ok: boolean; face?: number; expected: number }` et `{ type: 'duelUndo'; expected: number }`.
  - `expected` est la longueur de l'historique vue par l'animateur ;
  - le service ne fait rien si elle diffère ;
  - schéma de la route : `face` est un entier de 0 à 29, `expected` un entier de 0 à 1000.
- Service :
  - dans `commit` : vérifier qu'une manche duel est ouverte, que `expected` correspond et `canJudge`, puis ajouter le jugement ;
  - si le nouvel état a un gagnant, fermer la manche : `status: 'closed'` et la clé dans `scored` ;
  - après le commit, `claimWin` puis `addScoreEvent` (barème de la question) ;
  - `duelUndo` est refusé s'il y a un gagnant ou un historique vide.
- Instantané public : `round.duel = { teams: { teamId, lives, alive }[]; turnTeamId; last: { teamId; ok; text; image? } | null; cited: { index; name; image }[]; winnerTeamId; exhausted }` pour toute manche duel. `last` donne le dernier jugement révélé.
  - `last` sur un ❌ de visage : `{ teamId, ok: false, text: 'Raté' }`.
- Instantané de l'animateur : `duel: null | { prompt: string | null; expected: number; faces?: { index; name; cited }[] }`.
- `duel: FormatDef<DuelContent>` :
  - `label` : `'Duel'` ;
  - `hostView(c)` : `answer` = la liste complète (un item par ligne), `notes` = la note ;
  - `summary` : `` `Orthographe (12 mots)` ``, `` `Calcul (10 calculs)` `` ou `` `Visages (20)` `` ;
  - `steps` et `duel` selon les Global Constraints.

- [ ] **Step 1 : écrire les tests qui échouent.**
  - **Schéma :**
    - les trois variantes valides passent ;
    - refuser `lives` à 0 ou 6, 0 ou 61 mots, un mot vide, 3 ou 31 visages, `seconds` à 9 ou 121.
  - **`duelStatus` :**
    - 2 équipes : l'alternance et le départ décalé par `itemIndex` ;
    - un ❌ retire une vie, puis élimination et gagnant ;
    - 3 équipes : une équipe éliminée est sautée ;
    - liste : `nextItem` avance, et `exhausted` à la fin ;
    - visages : `cited` se remplit ;
    - un historique vide donne toutes les vies et la première équipe.
  - **`canJudge` :** gagnant, épuisement, visage déjà cité, visage hors bornes, `face` sur une liste.
  - **publicView :**
    - orthographe et calcul : le JSON ne contient aucun mot ni calcul, à aucune étape ;
    - visages : images sans noms à l'étape 1, rien à l'étape 2, noms à l'étape 3.
  - **Reducer :**
    - une manche duel s'ouvre à `playStep` ;
    - après `resultStep`, revenir en arrière la garde fermée ;
    - `stepStartedAt` est posé à chaque déplacement.
  - **Service (store mémoire) :**
    - un jugement avec un `expected` périmé est ignoré ;
    - deux ✅ envoyés en même temps avec le même `expected` donnent un seul jugement ;
    - une victoire donne un seul événement de score, et la manche reste fermée ;
    - l'annulation restaure l'état précédent, et elle est refusée après une victoire ;
    - l'instantané public ne contient pas l'item courant, alors que celui de l'animateur le contient.
  - **Validation :** `SaveQuestionInput` accepte `format: 'duel'`.
- [ ] **Step 2 : lancer les tests.** Attendu : ÉCHEC.
- [ ] **Step 3 : implémenter.** Brancher `buildMetas`, l'instantané, le registre, l'énumération, l'entrée provisoire de `FORMAT_UI` et le schéma des commandes.
- [ ] **Step 4 : lancer** `npx tsc --noEmit && npm run lint && npm test`. Attendu : tout passe.
- [ ] **Step 5 : commit** : `feat(duel): moteur du duel et définition du format`

### Task 2 : Télé et télécommande

**Files :**
- Create : `src/formats/duel/ScreenView.tsx`, `src/formats/duel/RemotePanel.tsx`
- Modify : `src/formats/ui.tsx`, `src/app/animer/[code]/remote.tsx` (et `remote-logic.ts` si besoin)
- Test : `tests/formats/duel-view.test.ts` (helpers purs extraits)

**Télé :**
- **Étape 0 :**
  - le nom de la variante (« Duel : orthographe », « Duel : calcul mental », « Duel : grille de visages ») ;
  - les cœurs de chaque équipe, à sa couleur ;
  - pour les visages : « Mémorisez la grille ! ».
- **Mémorisation (visages, étape 1) :**
  - la grille des images ;
  - un compte à rebours `stepStartedAt + seconds*1000`, avec l'horloge serveur ;
  - « Temps écoulé » à zéro.
- **Duel :**
  - les cœurs de chaque équipe, l'équipe dont c'est le tour mise en avant, et les équipes éliminées grisées ;
  - le dernier jugement en très grand : ✅ ou ❌ et le texte révélé (`tv-fade-in`) ;
  - pour les visages : la grille, avec les cases citées remplies (image et nom) et les autres masquées.
- **Résultat :**
  - « L'équipe X remporte le duel ! » ou « Pas de gagnant », avec les cœurs restants ;
  - pour les visages : la grille complète, avec les noms.

**Télécommande** (pendant une manche duel ouverte) :
- l'équipe dont c'est le tour ;
- **liste :** l'item à lire en grand (`prompt`), puis deux boutons « ✅ Correct » et « ❌ Raté » d'au moins 64 px ;
- **visages :** la liste des noms, en boutons. Un nom cité est grisé et désactivé. Toucher un nom envoie ✅ avec `face`, et un bouton « ❌ Raté (répétition, absent, oubli) » est disponible ;
- « Annuler le dernier jugement », avec confirmation ;
- « Plus d'items : passe à l'étape suivante ou corrige les scores à la main » quand les items sont épuisés ;
- chaque commande envoie `expected = host.duel.expected`. Les boutons sont désactivés pendant l'envoi et jusqu'à ce que `expected` change dans l'instantané.

- [ ] **Step 1 : écrire les tests des helpers purs.**
- [ ] **Step 2 : implémenter.**
- [ ] **Step 3 : lancer** `npx tsc --noEmit && npm run lint && npm test && npm run build`. Attendu : tout passe.
- [ ] **Step 4 : commit** : `feat(duel): écran télé et télécommande`

### Task 3 : Atelier Duel

**Files :**
- Create : `src/formats/duel/EditorForm.tsx` (`EditorProps`), `src/formats/duel/Preview.tsx`
- Delete : `src/formats/duel/Placeholder.tsx`
- Modify : `src/formats/ui.tsx`, `README.md` (« Formats disponibles : Swap Face, Drapeaux, Comparaison, Classement, Juste Prix, Duel »)

**Formulaire :**
- **Choix de la variante :** orthographe, calcul mental ou grille de visages. Changer de variante garde les autres saisies en mémoire, sans les enregistrer.
- **Vies :** 3 par défaut.
- **Orthographe :** une zone de texte, un mot par ligne. Les lignes vides sont ignorées.
- **Calcul :** des lignes « calcul » et « résultat », avec 5 lignes vides au départ.
- **Visages :**
  - de 4 à 30 visages, avec 8 cases vides au départ ;
  - chaque visage a un nom et une image (`ImageSourcePicker` et recherche Wikimedia, avec une clé stable par ligne, comme `src/formats/classement/EditorForm.tsx`) ;
  - une durée de mémorisation, 30 s par défaut.
- **Commun :** note, points, aperçu et « Enregistrer la question ».
- **Comportement :**
  - `noValidate` ;
  - erreurs en français ;
  - enregistrement bloqué pendant l'envoi d'une image.

**Aperçu :** les étapes 0 et de résultat, avec un faux `round` sans jugement. Pour les visages, l'étape de mémorisation aussi.

- [ ] **Step 1 : implémenter.**
- [ ] **Step 2 : lancer** `npx tsc --noEmit && npm run lint && npm test && npm run build`. Attendu : tout passe.
- [ ] **Step 3 : commit** : `feat(duel): formulaire de l'atelier`
