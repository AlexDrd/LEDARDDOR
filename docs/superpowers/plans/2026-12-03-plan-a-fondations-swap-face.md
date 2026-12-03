# Plan A — Fondations + Swap Face jouable — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Une partie de Swap Face jouable de bout en bout : l'animateur crée des questions dans l'Atelier, compose un quiz, lance l'écran télé, les joueurs rejoignent par QR code et tapent leurs réponses, l'animateur pilote depuis sa télécommande, scores automatiques.

**Architecture:** Next.js (App Router) héberge les 4 interfaces et des routes API minces. Toute la logique vit dans du TypeScript pur et testé : un moteur de partie (réducteur), un registre de formats, un service de partie qui dépend d'une interface `GameStore` (implémentée en mémoire pour les tests, et sur Supabase en production) et d'un `Broadcaster` (diffusion temps réel Supabase). Le serveur fait autorité : les clients ne reçoivent que des projections publiques, jamais les réponses.

**Tech Stack:** Next.js ≥ 15 (App Router, TypeScript strict), Tailwind CSS, Vitest, zod, @supabase/supabase-js v2 + @supabase/ssr, qrcode. Hébergement Vercel + Supabase (offres gratuites).

**Spec:** `docs/superpowers/specs/2026-12-03-ledarddor-design.md` — lire les §6, §7, §8 et §9.1 avant de commencer.

**Suite :** le Plan B (Drapeaux, Classement, Comparaison, Juste Prix, Duel) s'appuiera sur le registre de formats et le service définis ici.

## Global Constraints

- Interface entièrement en français.
- Les contenus (photos, MP3) ne vont jamais dans le repo (public) : uniquement dans le stockage Supabase. `*.pptx` reste ignoré.
- Les réponses attendues ne sont **jamais** envoyées aux téléphones des joueurs ni à l'écran télé avant l'étape de révélation (§11 du spec).
- La première bonne réponse reçue par le serveur gagne ; l'arbitrage se fait côté serveur (§8).
- Aucun blocage après une mauvaise réponse : envois illimités (§8).
- La manche se ferme dès la première réponse acceptée (auto ou validée par l'animateur) ; un gagnant affiché est définitif ; l'animateur peut corriger les scores (§8).
- De 2 à 4 équipes, 2 étant le cas courant (§6). Couleurs par défaut, dans l'ordre : `#E63946`, `#1D7BF2`, `#2BB673`, `#F4A300`.
- Une manche gagnée rapporte `question.points` (défaut 1) (§8).
- Scores affichables à tout moment, sans perdre l'endroit où l'on en est (§8).
- Écran télé lisible à 4 m ; charte inspirée du PPT : bleu nuit `#1F2F3A`, or `#B8864B`.
- Codes de partie : 4 lettres tirées de `ABCDEFGHJKLMNPQRSTUVWXYZ`.
- Un seul animateur : adresse e-mail dans la variable `HOST_EMAIL`.
- Nom affiché de l'application : **Le Dard d'Or** (titre des pages, en-têtes, accueil de l'écran télé).

## Review Focus

1. **Fuite de réponse** : la projection publique (écran, joueurs) d'un Swap Face à l'étape 0 ne contient ni noms inversés, ni vrais noms, ni chemins des photos originales. → test dans la Task 3 (format) et la Task 6 (snapshot).
2. **Réponse arrivée en retard** : une réponse envoyée après que l'animateur est passé à la révélation ou à la question suivante est refusée (`closed`), sans point ni changement d'état. → test dans la Task 6.
3. **Retour en arrière sur une question gagnée** : « précédent » sur une question déjà gagnée ne rouvre pas la manche, n'efface pas le gagnant et ne redonne pas de points. → tests dans les Tasks 4 et 6.
4. **Scores affichés en pleine question** : afficher puis masquer les scores pendant une manche ouverte ne la ferme pas, et les réponses restent acceptées. → tests dans les Tasks 4 et 6.
5. **Téléphone rechargé ou verrouillé** : un joueur qui recharge la page retrouve son équipe et l'état courant, sans ressaisie. Un client qui a raté des diffusions se resynchronise sur la version la plus haute. → tests dans la Task 6 (`getPlayerSnapshot`) et la Task 7 (`mergeSnapshot`).

---

## Prérequis humains (à faire par l'animateur, guidé par l'exécutant)

- **Avant la Task 7** : créer un projet Supabase gratuit, activer la connexion par e-mail (lien magique), ajouter `http://localhost:3000/**` aux URL de redirection, puis fournir `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY` et `SUPABASE_SERVICE_ROLE_KEY` dans `.env.local` (jamais commité). Donner l'identifiant du projet et le mot de passe de la base pour `supabase link`.
- **Avant la Task 12** : créer un compte Vercel et importer le repo GitHub.

Docker n'est pas installé : on utilise directement le projet Supabase hébergé, sans Supabase local.

---

## File Structure

```
src/
  lib/matching.ts                 normalisation + tolérance des réponses tapées
  lib/codes.ts                    codes de partie, jetons joueurs (génération + hachage)
  formats/types.ts                interface FormatDef, PublicItemView
  formats/registry.ts             getFormat(id), liste des formats
  formats/swap-face/definition.ts schéma, noms inversés, vues publiques et animateur
  formats/swap-face/ScreenView.tsx    rendu télé
  formats/swap-face/EditorForm.tsx    formulaire Atelier
  engine/types.ts                 GameState, ItemMeta, HostAction
  engine/reducer.ts               initialState, reduceHost, applyWin
  engine/scores.ts                computeScores
  engine/snapshot.ts              types PublicSnapshot / PlayerSnapshot / HostSnapshot, mergeSnapshot
  server/store.ts                 interface GameStore + types de lignes
  server/memory-store.ts          implémentation en mémoire (tests)
  server/supabase-store.ts        implémentation Supabase
  server/broadcaster.ts           interface Broadcaster + RecordingBroadcaster + SupabaseBroadcaster
  server/game-service.ts          createGame, joinGame, snapshots, submitAnswer, hostAction
  server/deps.ts                  assemble les dépendances de production
  server/auth.ts                  requireHost()
  server/supabase-admin.ts        client service-role (serveur uniquement)
  client/supabase-browser.ts      client anon (navigateur)
  client/useGameChannel.ts        abonnement temps réel + resynchronisation
  client/media.ts                 mediaUrl(path), resizeImage(file)
  components/                     Scoreboard, TeamBadge, QrJoin, SpeedAnswerInput
  app/                            pages et routes (voir les tâches)
supabase/migrations/0001_init.sql
tests/                            miroir de src/ (*.test.ts)
tests/store-contract.ts           suite de tests partagée par les deux GameStore
```

---

### Task 1: Squelette du projet

**Files:**
- Create: projet Next.js à la racine (`package.json`, `tsconfig.json`, `next.config.ts`, `src/app/layout.tsx`, `src/app/page.tsx`, `src/app/globals.css`), `vitest.config.ts`, `.env.example`, `README.md`
- Modify: `.gitignore` (garder les entrées existantes)
- Test: `tests/smoke.test.ts`

**Interfaces:**
- Produces : `npm test` (exécute `vitest run`), `npm run build`, `npm run lint` ; alias d'import `@/` → `src/`.

- [ ] **Step 1: Générer l'application** avec `npx create-next-app@latest . --ts --tailwind --eslint --app --src-dir --import-alias "@/*" --use-npm`, en répondant non à Turbopack si on vous le demande. Si l'outil refuse un dossier non vide, générer dans un dossier temporaire puis déplacer les fichiers, sans écraser `docs/`, `.claude/` ni `.gitignore`.
- [ ] **Step 2: Installer** `vitest`, `@vitest/coverage-v8`, `zod`, `@supabase/supabase-js`, `@supabase/ssr` et `qrcode` (`@types/qrcode` en dev). Ajouter le script `"test": "vitest run"`. Dans `vitest.config.ts` : environnement `node`, alias `@` → `src`, fichiers `tests/**/*.test.ts`.
- [ ] **Step 3: Écrire `tests/smoke.test.ts`**, qui importe un module `@/lib/codes` encore inexistant et vérifie `expect(typeof generateGameCode).toBe('function')`.
- [ ] **Step 4: Lancer `npm test`** → FAIL (module introuvable).
- [ ] **Step 5: Créer `src/lib/codes.ts`** avec des fonctions vides typées : `generateGameCode(): string`, `generatePlayerToken(): string` et `hashToken(token: string): string`. Elles seront complétées à la Task 5.
- [ ] **Step 6: Lancer `npm test` et `npm run build`** → PASS, et le build réussit.
- [ ] **Step 7:** Remplir `.env.example` avec les clés `NEXT_PUBLIC_SUPABASE_URL=`, `NEXT_PUBLIC_SUPABASE_ANON_KEY=`, `SUPABASE_SERVICE_ROLE_KEY=`, `HOST_EMAIL=` et `CRON_SECRET=`. Dans le `README.md`, écrire en français : installation, `npm run dev`, `npm test` et les prérequis Supabase.
- [ ] **Step 8: Commit** `chore: squelette Next.js + Vitest`

---

### Task 2: Tolérance des réponses tapées

**Files:**
- Create: `src/lib/matching.ts`
- Test: `tests/lib/matching.test.ts`

**Interfaces:**
- Produces :
  - `normalizeAnswer(s: string): string`
  - `editDistance(a: string, b: string): number`
  - `allowedTypos(length: number): number`
  - `matchesAnswer(input: string, accepted: string[]): boolean`

Règles (calibrage = choix du constructeur, figé ici) :
- `normalizeAnswer` : décomposition NFD et suppression des diacritiques, minuscules, tout caractère hors `[a-z0-9]` remplacé par une espace, espaces regroupées, puis `trim`.
- `allowedTypos(n)` : 0 si n ≤ 4, 1 si n ≤ 8, 2 si n ≤ 14, 3 sinon. `n` est la longueur de la réponse acceptée normalisée.
- `matchesAnswer` est vrai si, pour au moins une réponse acceptée, l'une des deux distances suivantes est ≤ `allowedTypos` : (a) la distance entre les deux formes normalisées ; (b) la distance entre les formes dont les mots sont triés par ordre alphabétique. Une saisie vide est toujours fausse.

- [ ] **Step 1: Écrire les tests**

```ts
describe('normalizeAnswer', () => {
  it('retire accents, casse et ponctuation', () =>
    expect(normalizeAnswer('  Adèle   EXARCHOPOULOS !')).toBe('adele exarchopoulos'));
});
describe('matchesAnswer', () => {
  const acc = ['Lionel PUTIN', 'Vladimir MESSI'];
  it('accepte l’un des deux noms inversés', () => expect(matchesAnswer('vladimir messi', acc)).toBe(true));
  it('accepte l’ordre inversé des mots', () => expect(matchesAnswer('putin lionel', acc)).toBe(true));
  it('tolère une faute', () => expect(matchesAnswer('Lionel Putine', acc)).toBe(true));
  it('refuse un seul des deux', () => expect(matchesAnswer('Lionel', acc)).toBe(false));
  it('refuse le vrai nom', () => expect(matchesAnswer('Lionel Messi', acc)).toBe(false));
  it('refuse le vrai nom de l’autre', () => expect(matchesAnswer('Vladimir Poutine', acc)).toBe(false));
  it('accepte une variante listée', () => expect(matchesAnswer('Kirghizistan', ['Kirghizstan', 'Kirghizistan'])).toBe(true));
  it('tolère 2 fautes sur un nom long', () => expect(matchesAnswer('Thomas Exarcopoulo', ['Thomas EXARCHOPOULOS'])).toBe(true));
  it('refuse une saisie vide', () => expect(matchesAnswer('   ', acc)).toBe(false));
});
```

- [ ] **Step 2: Lancer `npx vitest run tests/lib/matching.test.ts`** → FAIL
- [ ] **Step 3: Implémenter `src/lib/matching.ts`** (Levenshtein classique en programmation dynamique sur deux lignes)
- [ ] **Step 4: Relancer** → PASS
- [ ] **Step 5: Commit** `feat: tolérance des réponses tapées`

---

### Task 3: Registre de formats + format Swap Face

**Files:**
- Create: `src/formats/types.ts`, `src/formats/registry.ts`, `src/formats/swap-face/definition.ts`
- Test: `tests/formats/swap-face.test.ts`

**Interfaces:**
- Consumes : `matchesAnswer` (Task 2) — pas directement : le format expose seulement ses réponses acceptées.
- Produces :

```ts
// src/formats/types.ts
export type FormatId = 'swap-face';
export interface PublicItemView { format: FormatId; step: number; data: Record<string, unknown> }
export interface HostItemView { answer: string; notes?: string }
export interface SpeedConfig<C> { openStep: number; revealStep: number; acceptedAnswers(content: C): string[] }
export interface FormatDef<C> {
  id: FormatId; label: string;
  schema: z.ZodType<C>;
  steps: number;                      // nombre d'étapes de révélation
  speed?: SpeedConfig<C>;
  publicView(content: C, step: number): Record<string, unknown>;
  hostView(content: C): HostItemView;
}
// src/formats/registry.ts
export function getFormat(id: FormatId): FormatDef<unknown>;   // lève une erreur si id inconnu
export const FORMATS: FormatDef<unknown>[];
// src/formats/swap-face/definition.ts
export interface Person { first: string; last: string }
export interface SwapFaceContent {
  personA: Person; personB: Person;
  swappedNames: [string, string];
  swapImages: string[];              // 1 ou 2 chemins de stockage
  originalImages: [string, string];  // photo de A, photo de B
  note?: string;
}
export function deriveSwappedNames(a: Person, b: Person): [string, string];
export const swapFace: FormatDef<SwapFaceContent>;
```

Valeurs figées par le spec (§9.1) :
- `deriveSwappedNames(a, b)` = `[a.first + ' ' + b.last.toUpperCase(), b.first + ' ' + a.last.toUpperCase()]`.
- `steps = 3`. L'étape 0 montre `swapImages`. L'étape 1 ajoute `swappedNames`. L'étape 2 ajoute `originalImages` et `realNames` (`"Prénom Nom"` de A puis de B).
- `speed = { openStep: 0, revealStep: 1 }`, et `acceptedAnswers` = `swappedNames`.
- `hostView.answer` = les deux noms inversés joints par `" / "`, avec `notes` = `note`.
- Le schéma impose 1 ou 2 `swapImages` et des noms non vides.

- [ ] **Step 1: Écrire les tests**

```ts
it('inverse prénoms et noms', () =>
  expect(deriveSwappedNames({ first: 'Lionel', last: 'Messi' }, { first: 'Vladimir', last: 'Putin' }))
    .toEqual(['Lionel PUTIN', 'Vladimir MESSI']));
it('étape 0 ne fuit rien', () => {
  const v = JSON.stringify(swapFace.publicView(sample, 0));
  for (const secret of ['PUTIN', 'MESSI', 'Messi', 'Putin', sample.originalImages[0], sample.originalImages[1]])
    expect(v).not.toContain(secret);
});
it('étape 1 révèle les noms inversés seulement', () => {
  const v = swapFace.publicView(sample, 1);
  expect(v.swappedNames).toEqual(['Lionel PUTIN', 'Vladimir MESSI']);
  expect(v.originalImages).toBeUndefined();
});
it('étape 2 révèle les originaux', () => expect(swapFace.publicView(sample, 2).originalImages).toEqual(sample.originalImages));
it('le schéma refuse 0 ou 3 images échangées', () => {
  expect(swapFace.schema.safeParse({ ...sample, swapImages: [] }).success).toBe(false);
  expect(swapFace.schema.safeParse({ ...sample, swapImages: ['a', 'b', 'c'] }).success).toBe(false);
});
it('le registre retrouve le format', () => expect(getFormat('swap-face').id).toBe('swap-face'));
```

`sample` : personA = Lionel Messi, personB = Vladimir Putin, `swapImages: ['media/x/swap.jpg']`, `originalImages: ['media/x/a.jpg', 'media/x/b.jpg']`.

- [ ] **Step 2: Lancer `npx vitest run tests/formats`** → FAIL
- [ ] **Step 3: Implémenter les trois fichiers**
- [ ] **Step 4: Relancer** → PASS
- [ ] **Step 5: Commit** `feat: registre de formats et format Swap Face`

---

### Task 4: Moteur de partie (réducteur pur) et scores

**Files:**
- Create: `src/engine/types.ts`, `src/engine/reducer.ts`, `src/engine/scores.ts`
- Test: `tests/engine/reducer.test.ts`, `tests/engine/scores.test.ts`

**Interfaces:**
- Produces :

```ts
// src/engine/types.ts
export type ItemKind = 'question' | 'scores' | 'title';
export interface ItemMeta { id: string; kind: ItemKind; steps: number; speed?: { openStep: number; revealStep: number } }
export interface RoundState { key: string; status: 'open' | 'closed' }
export interface GameState { phase: 'lobby' | 'playing' | 'ended'; index: number; step: number; overlay: 'scores' | null; round: RoundState | null }
export type HostAction = { type: 'start' } | { type: 'next' } | { type: 'prev' } | { type: 'toggleScores' } | { type: 'end' };
// src/engine/reducer.ts
export function initialState(): GameState;    // { phase:'lobby', index:-1, step:0, overlay:null, round:null }
export function reduceHost(s: GameState, a: HostAction, items: ItemMeta[], wonKeys: ReadonlySet<string>): GameState;
export function applyWin(s: GameState, roundKey: string, items: ItemMeta[]): GameState;
// src/engine/scores.ts
export function computeScores(teamIds: string[], events: { teamId: string; points: number }[]): Record<string, number>;
```

Règles :
- **`start`** : depuis `lobby`, on passe à `playing` avec `index` 0 et `step` 0.
- **`next`** : `step + 1` si `step < steps - 1`. Sinon `index + 1` et `step` 0. Au-delà du dernier élément, `phase` devient `ended`.
- **`prev`** : `step - 1` si `step > 0`. Sinon élément précédent, sur sa dernière étape. Rien ne bouge en `index` 0, `step` 0.
- **`toggleScores`** : inverse `overlay` sans toucher au reste.
- **`end`** : `phase` devient `ended`.
- En `ended` et en `lobby`, seuls `start` (en lobby) et `toggleScores` ont un effet.
- **Manche** (recalculée après chaque `start`, `next` et `prev`) : si l'élément courant a un `speed`, la clé `key` est `item.id`. Le statut est `closed` si `wonKeys.has(key)` ou si `step >= revealStep`, sinon `open` si `step >= openStep`. Sans `speed`, la manche vaut `null`.
- **`applyWin(s, key)`** : si `s.round` correspond à cette clé et est ouvert, il passe à `closed` et `step` devient `max(step, revealStep)`. C'est l'affichage automatique de la réponse au tableau, demandé par l'animateur. Sinon l'état reste inchangé.

- [ ] **Step 1: Écrire les tests** (`items` = `[title(1 étape), swap(3 étapes, speed 0/1, id 'q1'), scores(1)]`)

```ts
it('start ouvre la partie sur le premier élément', ...)          // phase playing, index 0, round null
it('next entre dans q1 et ouvre la manche', ...)                 // index 1, step 0, round {key:'q1', status:'open'}
it('next sur q1 révèle et ferme la manche sans gagnant', ...)    // step 1, round closed
it('applyWin ferme et saute à la révélation', ...)               // depuis step 0 → step 1, closed
it('applyWin sur une autre clé ne change rien', ...)
it('prev sur une question gagnée la garde fermée', ...)          // wonKeys {'q1'}, revenir à step 0 → status 'closed'
it('toggleScores pendant une manche ouverte la laisse ouverte', ...) // overlay 'scores', round open ; re-toggle → overlay null, même step
it('next après le dernier élément termine la partie', ...)
it('prev au tout début ne bouge pas', ...)
```

```ts
it('additionne les événements, équipes sans point à 0', () =>
  expect(computeScores(['a', 'b'], [{ teamId: 'a', points: 1 }, { teamId: 'a', points: 2 }, { teamId: 'a', points: -1 }]))
    .toEqual({ a: 2, b: 0 }));
```

- [ ] **Step 2: Lancer `npx vitest run tests/engine`** → FAIL
- [ ] **Step 3: Implémenter**
- [ ] **Step 4: Relancer** → PASS
- [ ] **Step 5: Commit** `feat: moteur de partie et calcul des scores`

---

### Task 5: GameStore (interface + mémoire), codes et jetons

**Files:**
- Create: `src/server/store.ts`, `src/server/memory-store.ts`, `tests/store-contract.ts`
- Modify: `src/lib/codes.ts`
- Test: `tests/server/memory-store.test.ts`, `tests/lib/codes.test.ts`

**Interfaces:**
- Consumes : `GameState`, `ItemKind` (Task 4), `FormatId` (Task 3).
- Produces :

```ts
// src/server/store.ts
export interface GameRow { id: string; code: string; quizId: string; hostChannel: string; state: GameState; version: number }
export interface TeamRow { id: string; gameId: string; name: string; color: string; position: number }
export interface PlayerRow { id: string; gameId: string; teamId: string; nickname: string; tokenHash: string }
export interface AttemptRow { id: string; gameId: string; roundKey: string; playerId: string; teamId: string; text: string; accepted: boolean; createdAt: string }
export interface WinRow { gameId: string; roundKey: string; teamId: string; playerId: string | null; answer: string; source: 'auto' | 'host' }
export interface ScoreEventRow { id: string; gameId: string; teamId: string; points: number; reason: 'round' | 'bonus' | 'correction'; roundKey: string | null; createdAt: string }
export interface QuizItemRow { id: string; position: number; kind: ItemKind; label: string | null;
  question: { id: string; format: FormatId; content: unknown; points: number } | null }
export class CodeTakenError extends Error {}
export interface GameStore {
  createGame(input: { code: string; quizId: string; hostChannel: string; state: GameState; teams: { name: string; color: string }[] }): Promise<GameRow>; // CodeTakenError si code existant
  getGameByCode(code: string): Promise<GameRow | null>;
  listActiveGames(): Promise<GameRow[]>;                          // phase ≠ 'ended', plus récentes d'abord
  updateGameState(gameId: string, expectedVersion: number, state: GameState): Promise<boolean>; // version+1 si expectedVersion correspond
  touchGame(gameId: string): Promise<number>;                     // version+1 inconditionnel (atomique), renvoie la nouvelle version — ajouté en revue de la Task 6
  listTeams(gameId: string): Promise<TeamRow[]>;                   // triées par position
  createPlayer(input: { gameId: string; teamId: string; nickname: string; tokenHash: string }): Promise<PlayerRow>;
  findPlayerByTokenHash(gameId: string, tokenHash: string): Promise<PlayerRow | null>;
  updatePlayerTeam(playerId: string, teamId: string): Promise<void>;
  listPlayers(gameId: string): Promise<PlayerRow[]>;               // tous les joueurs de la partie, par ordre d'arrivée
  insertAttempt(input: Omit<AttemptRow, 'id' | 'createdAt'>): Promise<AttemptRow>;
  getAttempt(attemptId: string): Promise<AttemptRow | null>;
  listAttempts(gameId: string, roundKey: string, limit: number): Promise<AttemptRow[]>; // plus récentes d'abord
  claimWin(win: WinRow): Promise<boolean>;                         // atomique : false si (gameId, roundKey) déjà gagné
  listWins(gameId: string): Promise<WinRow[]>;
  addScoreEvent(input: Omit<ScoreEventRow, 'id' | 'createdAt'>): Promise<void>;
  listScoreEvents(gameId: string): Promise<ScoreEventRow[]>;
  getQuizItems(quizId: string): Promise<QuizItemRow[]>;            // triés par position
  recordPlayed(gameId: string, questionIds: string[]): Promise<void>;
}
// src/server/memory-store.ts
export class MemoryGameStore implements GameStore { seedQuiz(quizId: string, items: QuizItemRow[]): void; /* + GameStore */ }
// tests/store-contract.ts
export function runStoreContract(name: string, makeStore: () => Promise<GameStore & { seedQuiz(quizId: string, items: QuizItemRow[]): Promise<void> | void }>): void;
// src/lib/codes.ts
export function generateGameCode(): string;     // 4 lettres de ABCDEFGHJKLMNPQRSTUVWXYZ, crypto.getRandomValues
export function generatePlayerToken(): string;  // 32 octets aléatoires en base64url
export function hashToken(token: string): string; // SHA-256 hex (node:crypto)
```

- [ ] **Step 1: Écrire `tests/store-contract.ts`** (une suite `describe(name)` réutilisable), avec ces cas :
  - `createGame` puis `getGameByCode` renvoient la partie, en version 1, avec ses équipes triées ;
  - un code déjà pris lève `CodeTakenError` ;
  - `updateGameState` avec la bonne version renvoie `true` et incrémente ; avec une version périmée, `false` et rien ne change ;
  - **`claimWin` en concurrence** : `Promise.all` de 20 appels sur la même manche (10 par équipe) donne exactement un `true` ;
  - `listAttempts` renvoie les plus récentes d'abord et respecte `limit` ;
  - `findPlayerByTokenHash` retrouve le joueur ;
  - `listPlayers` renvoie les joueurs dans l'ordre d'arrivée ;
  - `getQuizItems` renvoie les éléments triés.
- [ ] **Step 2: Écrire `tests/server/memory-store.test.ts`** = `runStoreContract('MemoryGameStore', async () => new MemoryGameStore())`, et `tests/lib/codes.test.ts` (format du code `/^[A-HJ-NP-Z]{4}$/` sur 200 tirages, jeton d'au moins 43 caractères, hachage déterministe de 64 caractères hexadécimaux).
- [ ] **Step 3: Lancer `npx vitest run tests/server tests/lib/codes.test.ts`** → FAIL
- [ ] **Step 4: Implémenter** `store.ts`, `memory-store.ts` (des `Map` ; `claimWin` est synchrone avant tout `await`, donc atomique) et `codes.ts`. Les identifiants viennent de `crypto.randomUUID()`.
- [ ] **Step 5: Relancer** → PASS
- [ ] **Step 6: Commit** `feat: interface GameStore, implémentation mémoire, codes et jetons`

---

### Task 6: Service de partie

**Files:**
- Create: `src/server/broadcaster.ts`, `src/engine/snapshot.ts` (types uniquement ; `mergeSnapshot` arrive à la Task 7), `src/server/game-service.ts`
- Test: `tests/server/game-service.test.ts`

**Interfaces:**
- Consumes : Tasks 2 à 5.
- Produces :

```ts
// src/server/broadcaster.ts
export interface Broadcaster { send(topic: string, event: string, payload: unknown): Promise<void> }
export class RecordingBroadcaster implements Broadcaster { messages: { topic: string; event: string; payload: unknown }[] }
export const gameTopic = (code: string) => `game:${code}`;      // événement 'snapshot' : PublicSnapshot
export const hostTopic = (hostChannel: string) => `host:${hostChannel}`; // événements 'attempt' (AttemptRow), 'changed' ({version})
// src/engine/snapshot.ts
export interface TeamView { id: string; name: string; color: string; score: number; players: number; nicknames: string[] }
export interface PublicSnapshot {
  code: string; version: number; phase: GameState['phase']; overlay: GameState['overlay'];
  teams: TeamView[];
  current: null | { itemId: string; kind: ItemKind; label: string | null; step: number; steps: number;
    view: PublicItemView | null;
    round: null | { status: 'open' | 'closed'; winner: null | { teamId: string; answer: string } } };
}
export interface PlayerSnapshot extends PublicSnapshot { me: { playerId: string; nickname: string; teamId: string } }
export interface HostSnapshot extends PublicSnapshot { hostChannel: string; host: HostItemView | null; attempts: AttemptRow[]; nextLabel: string | null }
// src/server/game-service.ts
export interface Deps { store: GameStore; broadcaster: Broadcaster }
export class NotFoundError extends Error {}
export type AnswerResult = 'won' | 'wrong' | 'closed' | 'too_late';
export type HostCommand = HostAction
  | { type: 'acceptAttempt'; attemptId: string }
  | { type: 'adjustScore'; teamId: string; points: number; reason: 'bonus' | 'correction' };
export function createGame(d: Deps, input: { quizId: string; teams: { name: string; color: string }[] }): Promise<{ code: string }>;
export function joinGame(d: Deps, code: string, input: { nickname: string; teamId: string; token?: string }): Promise<{ playerId: string; teamId: string; token: string }>;
export function getPublicSnapshot(d: Deps, code: string): Promise<PublicSnapshot>;
export function getPlayerSnapshot(d: Deps, code: string, token: string): Promise<PlayerSnapshot>;
export function getHostSnapshot(d: Deps, code: string): Promise<HostSnapshot>;
export function submitAnswer(d: Deps, code: string, token: string, text: string): Promise<AnswerResult>;
export function hostAction(d: Deps, code: string, cmd: HostCommand): Promise<void>;
```

Comportement figé :
- **`createGame`** : de 2 à 4 équipes (sinon `Error`). Code via `generateGameCode`, avec jusqu'à 10 nouvelles tentatives sur `CodeTakenError`. `hostChannel` = `generatePlayerToken()`. État initial = `initialState()`.
- **`joinGame`** :
  - si `token` correspond à un joueur de la partie, on met à jour son équipe si elle diffère et on renvoie le **même** jeton ;
  - sinon, on crée un joueur avec un nouveau jeton (seul le haché est stocké) ;
  - pseudo de 1 à 20 caractères après `trim` ; équipe inconnue → `Error`.
- **Construction des `ItemMeta`** depuis `getQuizItems` : une question prend `steps` et `speed` de `getFormat(format)` ; les éléments `scores` et `title` ont `steps` 1.
- **Projection publique** : `current.view` = `{ format, step, data: format.publicView(content, step) }`. Le contenu brut ne sort jamais du service. `winner` vient de `listWins`. Les scores viennent de `computeScores`.
- **Toute mutation** (join, réponse gagnante, commande animateur) passe par une mise à jour `updateGameState` qui incrémente `version`, même si l'état est inchangé : c'est un « touch ». Cette mise à jour est relancée jusqu'à 5 fois sur conflit de version. Ensuite, on diffuse `snapshot` sur `gameTopic` et `changed` sur `hostTopic`.
- **`submitAnswer`** :
  1. jeton inconnu → `NotFoundError` ;
  2. si la manche n'est pas `open` → `closed`, sans enregistrer de tentative ;
  3. sinon, on teste `matchesAnswer(text, speed.acceptedAnswers(content))` et on enregistre la tentative avec `accepted`, puis on la diffuse sur `hostTopic` (événement `attempt`) ;
  4. faux → `wrong` ;
  5. juste → `claimWin`. Si refusé → `too_late`. Si accepté → `addScoreEvent(points = question.points, reason 'round')`, `applyWin`, mise à jour de l'état, diffusion, puis `won`.
- **`acceptAttempt`** : il n'agit que si la tentative appartient à la manche courante et que la manche est `open`. Il réutilise le même chemin `claimWin` → points → `applyWin`, avec `source: 'host'`. Sinon, il ne fait rien.
- **`adjustScore`** : ajoute un `ScoreEvent` (les points peuvent être négatifs).
- **`end`** : appelle aussi `recordPlayed` avec les questions dont l'index est ≤ l'index courant.
- **`HostSnapshot.attempts`** : les 50 dernières tentatives de la manche courante.
- **`TeamView.players` / `nicknames`** : nombre et pseudos des joueurs de l'équipe, issus de `listPlayers` (l'écran affiche les pseudos dans le lobby et à la remise du Dard d'Or).
- **`HostSnapshot.nextLabel`** : pour l'élément suivant, son `label` s'il en a un ; sinon le `label` du format pour une question ; « Scores » pour un élément `scores` ; `null` s'il n'y a plus rien.

- [ ] **Step 1: Écrire les tests** (quiz semé : `title`, `q1` Swap Face Messi/Putin, `scores`, `q2` Swap Face ; 2 équipes ; joueurs a1, a2 dans A et b1 dans B)

```ts
it('crée une partie avec un code de 4 lettres', ...)
it('refuse 1 ou 5 équipes', ...)
it('rejoindre avec le même jeton garde le joueur et change d’équipe', ...)
it('getPlayerSnapshot après rechargement renvoie équipe et question courante', ...)   // Review Focus 5
it('snapshot public étape 0 sans secret', ...)        // JSON ne contient ni 'PUTIN' ni 'Messi' ni originalImages ; Review Focus 1
it('mauvaise réponse → wrong, tentative visible côté animateur', ...)
it('30 mauvaises réponses d’affilée sont toutes acceptées sans blocage', ...)
it('bonne réponse → won, +1 point, manche fermée, étape 1 affichée', ...)
it('20 bonnes réponses simultanées des deux équipes → un seul won, un seul point', ...)  // les autres 'too_late'
it('réponse après révélation manuelle → closed, pas de point', ...)   // Review Focus 2
it('réponse après passage à la question suivante → closed', ...)     // Review Focus 2
it('prev sur q1 gagnée : manche fermée, gagnant conservé, pas de double point', ...) // Review Focus 3
it('scores affichés en pleine manche : réponse encore acceptée', ...)  // Review Focus 4
it('acceptAttempt d’une tentative refusée fait gagner son équipe', ...)
it('acceptAttempt quand la manche est déjà gagnée ne fait rien', ...)
it('adjustScore bonus +1 et correction -1', ...)
it('chaque mutation diffuse un snapshot de version croissante', ...)
it('end marque les questions jouées', ...)
```

- [ ] **Step 2: Lancer `npx vitest run tests/server/game-service.test.ts`** → FAIL
- [ ] **Step 3: Implémenter** `broadcaster.ts`, `snapshot.ts` et `game-service.ts`
- [ ] **Step 4: Relancer toute la suite `npm test`** → PASS
- [ ] **Step 5: Commit** `feat: service de partie (arbitrage, scores, projections)`

---

### Task 7: Supabase — schéma, store, diffusion, auth, routes API

*(Prérequis humain : projet Supabase créé et `.env.local` rempli.)*

**Files:**
- Create: `supabase/migrations/0001_init.sql`, `src/server/supabase-admin.ts`, `src/server/supabase-store.ts`, `src/server/deps.ts`, `src/server/auth.ts`, `src/client/supabase-browser.ts`, `src/middleware.ts`, `src/app/connexion/page.tsx`, `src/app/auth/callback/route.ts`
- Create (routes) :
  - `src/app/api/games/[code]/route.ts` (GET public) ;
  - `src/app/api/games/[code]/join/route.ts` (POST) ;
  - `src/app/api/games/[code]/me/route.ts` (GET, en-tête `x-player-token`) ;
  - `src/app/api/games/[code]/answer/route.ts` (POST `{ token, text }` → `{ result }`) ;
  - `src/app/api/host/games/route.ts` (GET liste, POST création) ;
  - `src/app/api/host/games/[code]/route.ts` (GET host snapshot) ;
  - `src/app/api/host/games/[code]/action/route.ts` (POST `HostCommand`) ;
  - `src/app/api/cron/keepalive/route.ts`
- Modify: `src/engine/snapshot.ts` (ajouter `mergeSnapshot`)
- Create: `src/client/useGameChannel.ts`
- Test: `tests/server/supabase-store.test.ts` (contrat, ignoré sans `SUPABASE_TEST=1`), `tests/engine/merge-snapshot.test.ts`

**Interfaces:**
- Produces :

```ts
// src/server/auth.ts
export async function requireHost(): Promise<{ email: string }>; // lève HostOnlyError si pas connecté ou e-mail ≠ HOST_EMAIL
// src/server/deps.ts
export function getDeps(): Deps;   // SupabaseGameStore + SupabaseBroadcaster, singleton par instance serveur
// src/server/broadcaster.ts (ajout)
export class SupabaseBroadcaster implements Broadcaster {} // POST {URL}/realtime/v1/api/broadcast, en-têtes apikey + Authorization: Bearer service-role, corps { messages: [{ topic, event, payload }] }
// src/engine/snapshot.ts (ajout)
export function mergeSnapshot<T extends PublicSnapshot>(prev: T | null, next: T): T; // garde la version la plus haute
// src/client/useGameChannel.ts
export function useGameChannel<T extends PublicSnapshot>(opts: { topic: string; fetchSnapshot: () => Promise<T>; extraTopic?: { topic: string; onEvent: (event: string, payload: unknown) => void } }): T | null;
```

Schéma (`0001_init.sql`), RLS activé partout, **aucune politique anon** (tout passe par les routes serveur en service-role) :
- `themes(id uuid pk default gen_random_uuid(), name text not null, created_at timestamptz default now())`
- `questions(id uuid pk, theme_id uuid fk → themes on delete cascade, format text not null, content jsonb not null, points int not null default 1, created_at, updated_at)`
- `quizzes(id uuid pk, title text not null, created_at)`
- `quiz_items(id uuid pk, quiz_id fk on delete cascade, position int not null, kind text check (kind in ('question','scores','title')), question_id uuid null fk → questions on delete set null, label text null)`
- `games(id uuid pk, code text unique not null, quiz_id fk, host_channel text not null, state jsonb not null, version int not null default 1, created_at, ended_at timestamptz null)`
- `teams(id uuid pk, game_id fk on delete cascade, name, color, position int)`
- `players(id uuid pk, game_id fk on delete cascade, team_id fk, nickname, token_hash text not null, created_at)` + index unique `(game_id, token_hash)`
- `answer_attempts(id uuid pk, game_id, round_key text, player_id, team_id, text, accepted bool, created_at)` + index `(game_id, round_key, created_at desc)`
- `round_wins(game_id, round_key, team_id, player_id null, answer, source text, created_at, primary key (game_id, round_key))`
- `score_events(id uuid pk, game_id, team_id, points int, reason text, round_key text null, created_at)`
- `played_questions(question_id fk, game_id fk, played_at timestamptz default now(), primary key (question_id, game_id))`
- Bucket de stockage `media`, en lecture publique (les chemins sont des UUID impossibles à deviner, et ne sont exposés qu'à la révélation).

Notes d'implémentation :
- `claimWin` = `insert … on conflict do nothing` ; on regarde si une ligne a été insérée.
- `updateGameState` = `update games set state, version = version + 1 where id = $1 and version = $2`, en vérifiant le nombre de lignes modifiées.
- `touchGame` = `update games set version = version + 1 where id = $1 returning version` (une seule requête, donc atomique).
- Les éléments triés « par ordre d'arrivée » (`listPlayers`, `listAttempts`, `listActiveGames`) ont besoin d'une colonne de départage (`seq bigserial` ou `bigint generated always as identity`) en plus de `created_at`.
- Les routes sont minces : validation zod du corps, appel au service, puis traduction des erreurs (`NotFoundError` → 404, `HostOnlyError` → 401, erreurs de validation → 400).
- Le middleware rafraîchit la session Supabase (patron `@supabase/ssr`) et redirige `/animer`, `/atelier` et `/ecran` (exactement, sans code) vers `/connexion` si l'utilisateur n'est pas connecté. **`/ecran/[code]` et `/jouer/**` restent publics.**
- `/connexion` envoie un lien magique (`signInWithOtp`) ; `/auth/callback` échange le code contre une session.
- Le cron `keepalive` exige l'en-tête `Authorization: Bearer ${CRON_SECRET}` et fait un `select` trivial sur `games`.
- `useGameChannel` :
  1. au montage, il appelle `fetchSnapshot` ;
  2. il s'abonne en diffusion à `topic`, sur l'événement `snapshot` → `mergeSnapshot` ;
  3. à chaque reconnexion du canal ou retour de visibilité de l'onglet (`visibilitychange`), il rappelle `fetchSnapshot` ;
  4. `extraTopic` sert à la télécommande (événements `attempt` et `changed` → refetch).

- [ ] **Step 1: Écrire `tests/engine/merge-snapshot.test.ts`** : `null` + v3 → v3 ; v5 + v4 → v5 (l'ancienne est ignorée) ; v5 + v6 → v6.
- [ ] **Step 2: Lancer** → FAIL, **implémenter `mergeSnapshot`**, **relancer** → PASS
- [ ] **Step 3: Écrire la migration et l'appliquer** : `npx supabase link --project-ref <ref>` puis `npx supabase db push`. Solution de repli : coller le SQL dans l'éditeur SQL du tableau de bord. Attendu : tables et bucket visibles dans le tableau de bord.
- [ ] **Step 4: Implémenter `SupabaseGameStore`** et `tests/server/supabase-store.test.ts` = `runStoreContract` sur une partie de test. Le test est ignoré si `process.env.SUPABASE_TEST !== '1'`, et nettoie ses lignes en `afterAll`. `seedQuiz` insère un thème, des questions, un quiz et ses éléments.
- [ ] **Step 5: Lancer `SUPABASE_TEST=1 npx vitest run tests/server/supabase-store.test.ts`** → PASS, y compris le test de concurrence `claimWin`.
- [ ] **Step 6: Implémenter** `SupabaseBroadcaster`, `deps.ts`, `auth.ts`, le middleware, la connexion, les routes et `useGameChannel`.
- [ ] **Step 7: Vérifier à la main** : `npm run dev`, connexion par lien magique avec `HOST_EMAIL`, puis `curl -X POST localhost:3000/api/games/ABCD/answer` → 404. Attendu : 404 propre, pas de 500. `npm test` et `npm run build` passent.
- [ ] **Step 8: Commit** `feat: persistance Supabase, diffusion temps réel, auth animateur, routes API`

---

### Task 8: Téléphone joueur (`/jouer`)

**Files:**
- Create: `src/app/jouer/page.tsx` (saisie du code), `src/app/jouer/[code]/page.tsx`, `src/components/SpeedAnswerInput.tsx`, `src/components/TeamBadge.tsx`

**Interfaces:**
- Consumes : routes `GET /api/games/[code]`, `POST …/join`, `GET …/me`, `POST …/answer` ; `useGameChannel` ; `PublicSnapshot`.
- Le jeton est stocké en `localStorage` sous la clé `ledarddor:player:${code}`.

Comportement :
- **Code inconnu** → message « Partie introuvable ».
- **Sans jeton valide** : on affiche le formulaire pseudo + choix d'équipe (boutons aux couleurs des équipes, avec le nombre de joueurs). Avec un jeton valide, on va directement au jeu. Un bouton « Changer d'équipe » rappelle `join` avec le jeton.
- **Pendant une manche `open` d'un format avec `speed`** : `SpeedAnswerInput` affiche un champ et un bouton « Envoyer ». Le champ est vidé après un envoi `wrong` et garde le focus. Selon le résultat :
  - `wrong` → « Raté, réessaie ! » (brièvement) ;
  - `won` → « Bravo, ton équipe marque ! » ;
  - `too_late` / `closed` → « Trop tard ! ».
- **Manche fermée avec gagnant** → « L'équipe X a trouvé », dans la couleur de l'équipe.
- **Sinon** → « Regardez l'écran 👀 » et le score de l'équipe.
- **La page ne montre jamais `current.view`** : ni image, ni nom. Le téléphone sert à répondre ; l'écran télé sert à montrer.
- Mobile d'abord : gros boutons, et le clavier ne doit pas masquer le champ.

- [ ] **Step 1: Implémenter les pages et composants**
- [ ] **Step 2: Vérifier avec le skill `run`** : créer une partie via `POST /api/host/games` (connecté), puis ouvrir `/jouer/CODE` dans deux profils de navigateur. Attendu : rejoindre, recharger (même équipe sans ressaisie), changer d'équipe. Le compteur de joueurs se met à jour sur l'autre profil.
- [ ] **Step 3: Commit** `feat: interface joueur`

---

### Task 9: Écran télé (`/ecran`)

**Files:**
- Create: `src/app/ecran/page.tsx` (choix du quiz + équipes, animateur connecté), `src/app/ecran/[code]/page.tsx`, `src/components/QrJoin.tsx`, `src/components/Scoreboard.tsx`, `src/formats/swap-face/ScreenView.tsx`, `src/client/media.ts`

**Interfaces:**
- Consumes : `POST /api/host/games`, `GET /api/games/[code]`, `useGameChannel`, `PublicSnapshot`.
- Produces : `mediaUrl(path: string): string` (URL publique du bucket `media`) ; `ScreenView` reçoit `{ view: PublicItemView; round; teams }`.

Comportement :
- **`/ecran`** : liste des quiz, nombre d'équipes (2 par défaut, jusqu'à 4), noms modifiables (par défaut « Équipe 1 »…) et couleurs par défaut des contraintes globales → création → redirection vers `/ecran/CODE`.
- **`/ecran/[code]`** :
  - un voile plein écran « Cliquez pour lancer la soirée » débloque l'audio, avec un `AudioContext` créé puis repris : c'est le clic exigé par le spec ;
  - en `lobby` : grand QR code vers `${origin}/jouer/${code}`, le code en très gros, et les équipes avec leurs joueurs qui arrivent ;
  - élément `title` : le libellé en très grand ;
  - élément `scores` : le tableau des scores.
- **Swap Face** : à l'étape 0, la ou les images échangées en grand. À l'étape 1, les noms inversés apparaissent en fondu, avec une bannière « Équipe X a trouvé ! » dans sa couleur s'il y a un gagnant. À l'étape 2, les deux photos originales apparaissent en fondu, avec les vrais noms.
- **`overlay === 'scores'`** : `Scoreboard` par-dessus n'importe quel écran, sans démonter la question en dessous.
- **`phase === 'ended'`** : classement final, puis la **remise du Dard d'Or** : le nom de l'équipe gagnante en très grand, dans sa couleur, avec la liste de ses joueurs et une animation de célébration (confettis en CSS). En cas d'égalité, toutes les équipes à égalité sont célébrées.
- Charte : fond bleu nuit, titres or, textes de 48 px minimum pour les noms, transitions en fondu (CSS). L'écran n'a aucun contrôle après le clic de lancement.

- [ ] **Step 1: Implémenter**
- [ ] **Step 2: Vérifier avec `run`**, en semant à la main en base un quiz Swap Face avec deux images de test. Faire avancer l'état via `POST …/action` avec `curl` : lobby → title → q1 étape 0 → la bonne réponse envoyée depuis `/jouer` déclenche automatiquement l'étape 1 avec la bannière de l'équipe → étape 2 → `toggleScores` deux fois → fin. Capturer chaque état.
- [ ] **Step 3: Commit** `feat: écran télé`

---

### Task 10: Télécommande de l'animateur (`/animer`)

**Files:**
- Create: `src/app/animer/page.tsx` (parties en cours), `src/app/animer/[code]/page.tsx`

**Interfaces:**
- Consumes : `GET /api/host/games`, `GET /api/host/games/[code]` (`HostSnapshot`), `POST …/action` (`HostCommand`), `useGameChannel` avec `extraTopic = hostTopic(hostChannel)`.

Comportement (mobile, utilisable d'une main) :
- **En haut** : l'élément courant (« 3/12 · Swap Face · étape 1/3 »), le libellé de l'élément suivant et les scores des équipes.
- **Bloc privé** : `host.answer` en gros, et `host.notes`.
- **Gros boutons** : « ◀ Précédent », « Suivant ▶ » et « Lancer » (en lobby), plus une bascule « Scores à l'écran ».
- **Fil des tentatives** de la manche courante, les plus récentes en haut : pseudo, équipe (couleur), texte, ✅/❌. Sur une tentative refusée, et tant que la manche est ouverte, un bouton « Valider » envoie `acceptAttempt`.
- **Par équipe** : « +1 bonus », « −1 » et « +1 » (corrections) via `adjustScore`.
- « Terminer la partie », avec confirmation.

- [ ] **Step 1: Implémenter**
- [ ] **Step 2: Vérifier avec `run`** : télécommande en vue mobile, écran et deux joueurs ouverts. Attendu :
  - une mauvaise réponse apparaît en direct dans le fil ;
  - « Valider » la fait gagner, et l'écran passe à la révélation ;
  - le bonus met à jour l'écran ;
  - la bascule des scores fonctionne en pleine manche ;
  - précédent / suivant parcourent tous les éléments.
- [ ] **Step 3: Commit** `feat: télécommande de l'animateur`

---

### Task 11: Atelier minimal (`/atelier`)

**Files:**
- Create: `src/app/atelier/page.tsx` (thèmes + quiz), `src/app/atelier/themes/[id]/page.tsx`, `src/app/atelier/questions/new/page.tsx`, `src/app/atelier/questions/[id]/page.tsx`, `src/app/atelier/quiz/[id]/page.tsx`, `src/app/atelier/actions.ts`, `src/app/api/host/media/route.ts`, `src/formats/swap-face/EditorForm.tsx`
- Modify: `src/client/media.ts` (ajouter `resizeImage`)
- Test: `tests/atelier/actions.test.ts`

**Interfaces:**
- Consumes : `getFormat(id).schema`, `deriveSwappedNames`, `requireHost`, client service-role.
- Produces :

```ts
// src/app/atelier/actions.ts  ('use server' ; chaque action appelle requireHost())
export async function createTheme(name: string): Promise<{ id: string }>;
export async function saveQuestion(input: { id?: string; themeId: string; format: FormatId; content: unknown; points: number }): Promise<{ id: string }>; // valide content avec getFormat(format).schema, sinon lève une erreur avec les messages zod
export async function deleteQuestion(id: string): Promise<void>;
export async function createQuiz(title: string): Promise<{ id: string }>;
export async function setQuizItems(quizId: string, items: { kind: ItemKind; questionId?: string; label?: string }[]): Promise<void>; // remplace tout, positions 0..n-1
// src/client/media.ts (ajout)
export async function resizeImage(file: File, maxSide?: number /* 1600 */): Promise<Blob>; // JPEG qualité 0.85 via canvas
```

- **`POST /api/host/media`** (multipart, champ `file`, réservé à l'animateur) stocke le fichier sous la clé `<uuid>.<ext>` du bucket `media` et renvoie `{ path }`, où `path` est cette clé (c'est ce que `mediaUrl` attend). Il refuse les fichiers de plus de 4 Mo et les types autres que image/jpeg, png, webp ou gif.
- **`EditorForm` Swap Face** :
  - prénom et nom de A et de B ; les noms inversés sont calculés en direct par `deriveSwappedNames` et restent modifiables (une fois modifiés, ils ne sont plus recalculés) ;
  - dépôt d'une ou deux images échangées et de deux photos originales (glisser-déposer ou appareil photo), redimensionnées avant envoi ;
  - note, points (1 par défaut) ;
  - aperçu des trois étapes, tel que l'écran les affichera.
- **Page quiz** : on ajoute des questions depuis les thèmes, une pause « Scores » ou un titre ; on réordonne avec ↑/↓ ; on enregistre via `setQuizItems`.

- [ ] **Step 1: Écrire `tests/atelier/actions.test.ts`**, en ciblant uniquement la validation, extraite dans une fonction pure `validateQuestionContent(format: FormatId, content: unknown): { ok: true } | { ok: false; errors: string[] }` exportée depuis `src/formats/registry.ts` : un contenu Swap Face valide → `ok` ; sans `originalImages` → `ok: false` avec un message.
- [ ] **Step 2: Lancer** → FAIL, **implémenter** `validateQuestionContent`, **relancer** → PASS
- [ ] **Step 3: Implémenter** les actions, la route média, les pages et `EditorForm`
- [ ] **Step 4: Vérifier avec `run`** : créer un thème, deux Swap Face avec de vraies images, puis un quiz « titre → q1 → scores → q2 ». Attendu : le quiz apparaît dans `/ecran` et se joue de bout en bout comme dans la Task 9.
- [ ] **Step 5: Commit** `feat: atelier minimal (thèmes, Swap Face, quiz)`

---

### Task 12: Déploiement et répétition générale

*(Prérequis humain : compte Vercel, repo importé.)*

**Files:**
- Create: `vercel.json` avec `{ "crons": [{ "path": "/api/cron/keepalive", "schedule": "0 8 * * *" }] }`
- Modify: `README.md` (section déploiement : variables Vercel, URL de redirection Supabase à ajouter pour le domaine de production)

- [ ] **Step 1:** Configurer les variables d'environnement sur Vercel (les mêmes que `.env.local`, plus `CRON_SECRET`), et ajouter `https://<domaine>/**` aux URL de redirection Supabase.
- [ ] **Step 2:** Pousser sur `main`. Attendu : le déploiement Vercel est vert.
- [ ] **Step 3: Répétition générale en production**, avec l'animateur :
  - ordinateur sur `/ecran`, casté sur la télé ;
  - téléphone de l'animateur sur `/animer` ;
  - au moins 3 téléphones, **dont un en 4G**, qui rejoignent par QR code ;
  - jouer le quiz de la Task 11 en entier, avec un téléphone verrouillé puis rouvert en pleine question (il doit se resynchroniser).
- [ ] **Step 4:** Appeler `curl -H "Authorization: Bearer $CRON_SECRET" https://<domaine>/api/cron/keepalive` → 200.
- [ ] **Step 5: Commit** `chore: déploiement Vercel et cron de maintien Supabase`
