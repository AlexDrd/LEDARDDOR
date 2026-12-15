# QR code de la soirée sur l'accueil — plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** quand une soirée est au salon, l'accueil (`/`) affiche son code et un QR code menant à `/jouer/CODE`.

**Architecture:** une fonction serveur choisit le code de la soirée au salon la plus récente ; un composant serveur (sous `Suspense`, avec `connection()`) l'affiche à la place du champ « Code de la soirée » via un petit composant client qui calcule l'origine et réutilise `QrJoin`.

**Tech Stack:** Next.js 16 (`cacheComponents`), React, TypeScript, Tailwind, vitest.

**Spec:** `docs/superpowers/specs/2026-12-15-qr-accueil-design.md`

## Global Constraints

- QR et code **uniquement** si une soirée est en `phase === 'lobby'` ; sinon l'accueil est inchangé.
- Plusieurs soirées au salon : la plus récente (`listActiveGames()` renvoie les plus récentes d'abord).
- Lien du QR : `${window.location.origin}/jouer/${code}`.
- Ne rien commiter : le propriétaire teste puis commite lui-même (règle de la passation).
- Tests lancés depuis `C:\Users\…` (C majuscule) : `npx vitest run`.

## Review Focus

- Soirée la plus récente en jeu, plus ancienne au salon : c'est l'ancienne au salon qui s'affiche (on peut encore la rejoindre).
- Base injoignable (Supabase en panne) : l'accueil s'affiche quand même, sans QR, avec le champ de code.
- Aucune soirée, ou toutes terminées : accueil inchangé.
- Code avec caractères à échapper : le lien utilise `encodeURIComponent(code)`.
- Rendu serveur : le composant client ne lit `window` qu'au montage (pas d'erreur d'hydratation).

---

### Task 1: choisir la soirée à afficher

**Files:**
- Create: `src/server/lobby.ts`
- Test: `tests/server/lobby.test.ts`

**Interfaces:**
- Produces: `lobbyCode(games: readonly GameRow[]): string | null` (premier jeu en `lobby` de la liste, déjà triée du plus récent au plus ancien) et `currentLobbyCode(store: Pick<Store, 'listActiveGames'>): Promise<string | null>` (renvoie `null` si le store lève une erreur).

- [ ] **Step 1: tests** — `lobbyCode` : `[]` → `null` ; `[playing A, lobby B, lobby C]` → `'B'` ; `[ended X, playing Y]` → `null`. `currentLobbyCode` : store qui lève → `null` ; store `[lobby Z]` → `'Z'`.
- [ ] **Step 2:** lancer `npx vitest run tests/server/lobby.test.ts` → échec (module absent).
- [ ] **Step 3:** écrire `src/server/lobby.ts`.
- [ ] **Step 4:** relancer → vert.

### Task 2: le bloc sur l'accueil

**Files:**
- Create: `src/components/HomeLobby.tsx` (composant serveur `HomeJoin`), `src/components/LobbyJoin.tsx` (client)
- Modify: `src/app/page.tsx` (remplacer `<JoinCodeForm compact />` par `<Suspense fallback={<JoinCodeForm compact />}><HomeJoin /></Suspense>`)

**Interfaces:**
- Consumes: `currentLobbyCode(getDeps().store)` (Task 1), `QrJoin({ url, size })`.
- Produces: `HomeJoin()` : `await connection()`, puis `<LobbyJoin code>` si un code, sinon `<JoinCodeForm compact />`. `LobbyJoin({ code }: { code: string })` : origine lue au montage, affiche « SOIRÉE EN COURS », le code en grand, le QR (taille lisible de loin, ~16em), « Scannez pour choisir votre pseudo ».

- [ ] **Step 1:** écrire les deux composants et brancher `page.tsx`.
- [ ] **Step 2:** `npx tsc --noEmit -p .` et `npx eslint src scripts tests` → propres ; `npx vitest run` → vert.
- [ ] **Step 3:** vérification manuelle (propriétaire) : créer une soirée sur `/ecran`, ouvrir `/` → QR + code ; scanner → page pseudo ; lancer la partie, recharger `/` → plus de QR.
