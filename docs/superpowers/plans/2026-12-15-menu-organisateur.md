# Menu organisateur et « Ma soirée » — plan de réalisation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** un menu ☰ commun à toutes les pages organisateur, `/animer` transformé en « Ma soirée », et la création d'une soirée qui mène à la télécommande.

**Architecture:** la logique du menu (quelle soirée mettre en avant, quelle entrée est active, texte d'invitation) est en fonctions pures testées dans `src/client/organizer-menu.ts`. Un composant client `OrganizerMenu` (bouton + panneau `dialog`) les utilise, lit `GET /api/host/games` à l'ouverture et `usePathname()` ; il est posé dans les en-têtes existants.

**Tech Stack:** Next.js 16 (`cacheComponents`, pages sous `<Activity>`), React, TypeScript, Tailwind, vitest (environnement `node` : pas de rendu de composant dans les tests).

**Spec:** `docs/superpowers/specs/2026-12-15-menu-organisateur-design.md`

## Global Constraints

- Menu **jamais** sur `/`, `/ecran/[code]`, `/jouer/**`, `/connexion`.
- Entrées, dans l'ordre : « 🎬 Ma soirée » (`/animer`), « ▶ Nouvelle soirée » (`/ecran`), « ✎ Atelier » (`/atelier`), « ⚙ Mon compte » (`/atelier/mot-de-passe`).
- Sous « Ma soirée », pour la soirée mise en avant : code + phase (« Salon » / « En cours »), « Télécommande » (`/animer/CODE`), « Écran télé ↗ » (`/ecran/CODE`, nouvel onglet), « Inviter 📤 » ; autres soirées ouvertes : une ligne code → `/animer/CODE`.
- Échec de `GET /api/host/games` : menu affiché sans la partie soirée, message « Soirées indisponibles ».
- Panneau depuis la gauche ; se ferme par ✕, toucher hors panneau, Échap, et à tout changement de page.
- Télécommande : barres du haut et du bas inchangées ; le ☰ va dans l'en-tête, à gauche du singe.
- Création : bouton principal « Lancer et piloter » → `/animer/CODE` ; secondaire « Lancer et afficher l'écran ici » → `/ecran/CODE`.
- « Nouvelle partie sur cet écran » devient « Nouvelle soirée » ; le paragraphe d'aide de `/animer` est supprimé.
- Ne rien commiter (règle du propriétaire). Tests depuis `C:\Users\…` (C majuscule).

## Review Focus

- Télécommande d'une soirée plus ancienne (`/animer/ABCD` alors que `PFYQ` est plus récente) : le menu met en avant ABCD (testé Task 1).
- Soirée de la page déjà terminée (absente de la liste active) : on met en avant la plus récente ouverte, sans planter (testé Task 1).
- Aucune soirée ouverte : pas de partie soirée, les autres entrées restent (testé Task 1).
- Code avec caractères à échapper dans les liens d'invitation : `encodeURIComponent` (testé Task 2).
- Retour arrière vers une page restée montée (`<Activity>`) : le menu doit être fermé (vérification manuelle, Task 3).

---

### Task 1: logique du menu

**Files:**
- Create: `src/client/organizer-menu.ts`
- Test: `tests/client/organizer-menu.test.ts`

**Interfaces:**
- Produces:
  - `type OpenGame = { code: string; phase: 'lobby' | 'playing' }`
  - `focusGame(games: readonly OpenGame[], pathname: string): { focus: OpenGame | null; others: OpenGame[] }` — `games` triées plus récentes d'abord ; sur `/animer/CODE[/…]`, `focus` = la soirée CODE si elle est dans la liste, sinon la première.
  - `activeEntry(pathname: string): 'soiree' | 'nouvelle' | 'atelier' | 'compte' | null` — `/animer…` → soiree, `/ecran` → nouvelle, `/atelier/mot-de-passe` → compte, `/atelier…` → atelier.
  - `PHASE_LABEL: Record<OpenGame['phase'], string>` = `{ lobby: 'Salon', playing: 'En cours' }`.

- [ ] **Step 1: tests** — `focusGame([PFYQ, ABCD], '/animer/ABCD')` → focus ABCD, others [PFYQ] ; `focusGame([PFYQ, ABCD], '/animer/ABCD/simulateur')` → focus ABCD ; `focusGame([PFYQ], '/animer/ZZZZ')` → focus PFYQ, others [] ; `focusGame([], '/atelier')` → `{ focus: null, others: [] }` ; `activeEntry` pour `/animer`, `/animer/ABCD`, `/ecran`, `/atelier/quiz/x`, `/atelier/mot-de-passe`, `/` (→ null).
- [ ] **Step 2:** `npx vitest run tests/client/organizer-menu.test.ts` → échec (module absent).
- [ ] **Step 3:** écrire `src/client/organizer-menu.ts`.
- [ ] **Step 4:** relancer → vert.

### Task 2: invitation partagée (deux liens)

**Files:**
- Create: `src/components/InviteButton.tsx` (déplacé depuis `src/app/animer/[code]/invite-button.tsx`, supprimé) ; `remote.tsx` importe le nouveau chemin.
- Modify: `src/client/organizer-menu.ts`
- Test: `tests/client/organizer-menu.test.ts`

**Interfaces:**
- Produces:
  - `inviteMessage(origin: string, code: string): { title: string; text: string; url: string }` — `title` « Le Dard d’Or » ; `url` = `${origin}/jouer/${encodeURIComponent(code)}` ; `text` contient le code, « Regarde l'écran : ${origin}/ecran/${enc} » et « Joue ici : » (l'URL joueur est passée dans `url`).
  - `shareInvite(code: string): Promise<string | null>` (dans `InviteButton.tsx`, exporté) — partage natif si disponible ; sinon copie le texte complet (avec les deux liens) et renvoie le message d'état à afficher (« Invitation copiée »), `null` si partagé ou annulé.
  - `InviteButton({ code })` inchangé pour l'appelant.

- [ ] **Step 1: tests** — `inviteMessage('https://x.app', 'PFYQ')` : `url === 'https://x.app/jouer/PFYQ'`, `text` contient `https://x.app/ecran/PFYQ` et `PFYQ` ; `inviteMessage('https://x.app', 'A B')` : `url` finit par `/jouer/A%20B`.
- [ ] **Step 2:** test → échec ; **Step 3:** implémenter, déplacer le composant ; **Step 4:** test → vert, `npx tsc --noEmit -p .` propre.

### Task 3: composant `OrganizerMenu` et pose dans les pages

**Files:**
- Create: `src/components/OrganizerMenu.tsx` (client)
- Modify: `src/components/AtelierShell.tsx` (en-tête : ☰ avant le titre), `src/app/animer/[code]/remote.tsx` (en-tête, à gauche de `MonkeyHead`), `src/app/animer/[code]/simulateur/simulator.tsx` (en-tête), `src/app/ecran/page.tsx` (en haut à gauche), `src/app/animer/page.tsx` (en haut à gauche ; refonte en Task 4)

**Interfaces:**
- Consumes: `focusGame`, `activeEntry`, `PHASE_LABEL` (Task 1) ; `shareInvite` (Task 2) ; `GET /api/host/games` → `{ games: { code, phase, version }[] }` (phase `ended` déjà exclue).
- Produces: `OrganizerMenu({ className }: { className?: string })`.

- [ ] **Step 1:** écrire le composant : bouton `aria-label="Menu organisateur"` ; panneau `role="dialog" aria-modal`, depuis la gauche, voile cliquable ; chargement de la liste à chaque ouverture (erreur → « Soirées indisponibles ») ; entrée active soulignée ; ferme sur Échap, ✕, voile, et quand `usePathname()` change ; focus rendu au bouton.
- [ ] **Step 2:** poser le menu dans les cinq pages listées.
- [ ] **Step 3:** `npx tsc --noEmit -p .`, `npx eslint src scripts tests`, `npx vitest run` → propres.
- [ ] **Step 4 (manuel, propriétaire) :** sur téléphone, ouvrir le menu depuis l'Atelier, la télécommande, la création ; naviguer puis revenir en arrière : menu fermé ; vérifier qu'il n'apparaît ni sur `/`, ni sur `/ecran/CODE`, ni sur `/jouer/CODE`.

### Task 4: « Ma soirée » (`/animer`)

**Files:**
- Modify: `src/app/animer/page.tsx`

**Interfaces:**
- Consumes: `getDeps().store.listActiveGames()`, `CloseGameButton`, `InviteButton` (Task 2), `OrganizerMenu` (Task 3).

- [ ] **Step 1:** carte « SOIRÉE EN COURS · CODE · Salon|En cours » avec « Piloter » (`/animer/CODE`, principal), « 📺 Écran télé ↗ » (`/ecran/CODE`, nouvel onglet), `InviteButton`, « Fermer cette soirée » ; « Autres soirées ouvertes » (code + phase → `/animer/CODE`, avec fermeture) ; boutons « ▶ Nouvelle soirée » (`/ecran`) et « ✎ Atelier » ; sans soirée : « Aucune soirée en cours » puis les deux boutons ; invitation mot de passe conservée ; texte d'aide supprimé.
- [ ] **Step 2:** `npx tsc --noEmit -p .`, `npx eslint src scripts tests` → propres.

### Task 5: créer une soirée mène à la télécommande

**Files:**
- Modify: `src/app/ecran/new-game-form.tsx`

**Interfaces:**
- Produces: `submit(target: 'animer' | 'ecran')` — après `POST /api/host/games`, `router.push('/animer/' + code)` ou `'/ecran/' + code`.

- [ ] **Step 1:** deux boutons : « Lancer et piloter » (principal, type submit → `animer`) et « Lancer et afficher l'écran ici » (secondaire → `ecran`) ; les deux désactivés pendant l'envoi.
- [ ] **Step 2:** `npx tsc --noEmit -p .`, `npx eslint src scripts tests`, `npx vitest run` → propres.
- [ ] **Step 3 (manuel) :** créer depuis le téléphone → télécommande ; depuis le PC avec le bouton secondaire → écran télé.
