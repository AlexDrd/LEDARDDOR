# Format Classement : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** le format Classement (« remettre dans l'ordre ») de bout en bout, sur le moteur « réponse par équipe » existant.

**Architecture :**
- **Définition :** une définition de format avec une seule manche équipe : ouverte à l'étape 1, révélée à l'étape 2.
- **Télé :** une vue qui replace les éléments rang par rang.
- **Téléphone :** un composant de réponse avec des flèches ▲ ▼.
- **Atelier :** un formulaire calqué sur celui de la Comparaison.

**Tech Stack :** Next.js 16.5, React 19, TypeScript strict, zod 4, Vitest 5. Aucune nouvelle dépendance, aucune migration.

**Spec :** `docs/superpowers/specs/2026-12-04-format-classement-design.md`

## Global Constraints

- **Next.js 16 :** lire `node_modules/next/dist/docs/` avant de toucher une page. Pas de `export const dynamic`. `FORMAT_UI` et `PLAYER_ANSWER` sont des registres client, jamais lus depuis un composant serveur.
- **Projet :**
  - aucune nouvelle dépendance, aucune variable d'environnement, aucune migration ;
  - tests dans `tests/**/*.test.ts`, environnement `node`, fonctions pures uniquement ;
  - texte visible en français.
- **Télé :** lisible à 4 m (48 px minimum), sans défilement avec 10 éléments, animations limitées à `transform`/`opacity` (`tv-fade-in`).
- **Contenu Classement**, exact :

  ```ts
  interface ClassementItem { id: string; name: string; image: string; value: number; source: string; anecdote?: string }
  interface ClassementContent { prompt: string; direction: 'asc' | 'desc'; unit: string; seconds: number; items: ClassementItem[]; note?: string }
  ```

  - `id` : 6 caractères `[a-z0-9]`, uniques dans la question ;
  - `items` : de 4 à 10 ;
  - `seconds` : entier de 10 à 180 (60 par défaut dans le formulaire) ;
  - `value` : nombre fini ;
  - `source` : URL http(s) obligatoire ;
  - `name`, `image` et `prompt` : non vides.
- **Étapes** : `steps = n + 3`. `team.rounds = [{ openStep: 1, revealStep: 2 }]`.
- **Bon ordre** : `correctOrder(c)` trie les éléments par `value`, en ordre croissant pour `asc` et décroissant pour `desc`. Le tri est stable.
- **Réponse** : les `id` séparés par des virgules. `isValid` exige une permutation exacte de tous les `id`.
- **Points** : `score = nombre de rangs r où value(réponse[r]) === value(correctOrder[r])`.
- **Vie privée (publicView, liste blanche)** :
  - étapes 0 et 1 : `{ prompt, unit, items: [{ id, name, image }] }`, trié par `id`, sans valeur, source ni anecdote ;
  - étape 1 + k (k de 1 à n) : en plus, `revealed: [{ id, name, image, value, anecdote? }]`, les k premiers rangs du bon ordre ;
  - étape n + 2 : `revealed` complet et `final: true`.
  - Les sources et la note ne sortent jamais.

## Review Focus

1. **Valeurs égales** : deux éléments de même valeur peuvent être placés dans les deux ordres sans perdre de point (test en Task 1).
2. **Réponse invalide** (id manquant, en double, inconnu, texte vide) : refusée par `isValid` (test en Task 1).
3. **Coéquipier qui modifie l'ordre** pendant que je déplace : mon téléphone finit par suivre l'ordre de l'équipe (`myTeamAnswer`), sans rester bloqué sur mon ordre local (helper pur testé en Task 2).
4. **10 éléments aux noms longs** sur la télé : rien ne déborde hors de la vue, et le texte reste à 48 px ou plus (revue).
5. **Équipe sans réponse** : 0 point, affichée « pas de réponse » au résultat final (test en Task 1 pour le score ; affichage en Task 2).

---

### Task 1 : Définition Classement et branchement

**Files :**
- Create : `src/formats/classement/definition.ts`
- Create : `src/formats/classement/Placeholder.tsx` (affichage télé et formulaire provisoires, « Format Classement en construction »)
- Modify : `src/formats/types.ts` (`FormatId` reçoit `'classement'`), `src/formats/registry.ts`, `src/server/atelier-input.ts`, `src/formats/ui.tsx`
- Test : `tests/formats/classement.test.ts`, `tests/server/atelier-input.test.ts`

**Interfaces (Produces) :**
- `correctOrder(c: ClassementContent): ClassementItem[]`
- `parseOrder(text: string): string[]` (découpe sur `,`, sans les espaces)
- `countWellPlaced(order: string[], ranked: { id: string; value: number }[]): number`, une fonction pure partagée par le score et la télé
- `classement: FormatDef<ClassementContent>` :
  - `label` : `'Classement'` ;
  - `hostView(c)` :
    - `answer` : une ligne par rang, par exemple `"1. Ortolan — 1950 ap. J.-C."`, avec `formatDisplayNumber` de `src/formats/comparaison/parse-number.ts` ;
    - `notes` : la note, puis une source par ligne ;
  - `summary` : `` `${prompt} (${n} éléments)` ``.

- [ ] **Step 1 : écrire les tests qui échouent.**
  - **Schéma :**
    - accepte 4 éléments valides ;
    - refuse 3 ou 11 éléments, des `id` en double, `seconds` à 9 ou 181, une source vide ou en `ftp:` et `value: NaN`.
  - **`correctOrder` :** `asc` et `desc`, et stabilité en cas d'égalité.
  - **`isValid` :**
    - accepte une permutation ;
    - refuse un `id` manquant, un `id` en double, un `id` inconnu et `''`.
  - **`score` :**
    - un ordre parfait donne n ;
    - un ordre inverse sur 4 valeurs distinctes donne 0 ;
    - deux valeurs égales échangées gardent tous leurs points.
  - **`publicView` :**
    - aux étapes 0 et 1, chaque élément a exactement les clés `{id, name, image}`, trié par `id`, sans clé `revealed` ;
    - à l'étape 2, `revealed` contient 1 élément avec `value` ;
    - à l'étape n + 2, `final` vaut `true` et `revealed` a n éléments ;
    - aucune `source` ni `note` dans le JSON, quelle que soit l'étape.
  - **Pas :** `steps` vaut n + 3 et `team.rounds` vaut `[{openStep:1, revealStep:2}]`.
  - **Validation :** `SaveQuestionInput` accepte `format: 'classement'`.
- [ ] **Step 2 : lancer les tests.** Attendu : ÉCHEC.
- [ ] **Step 3 : implémenter.** Brancher le registre, l'énumération et l'entrée provisoire de `FORMAT_UI`.
- [ ] **Step 4 : lancer** `npx tsc --noEmit && npm run lint && npm test`. Attendu : tout passe.
- [ ] **Step 5 : commit** : `feat(classement): définition du format`

### Task 2 : Télé et téléphone

**Files :**
- Create : `src/formats/classement/ScreenView.tsx` (`ScreenViewProps`)
- Create : `src/formats/classement/PlayerAnswer.tsx` (`PlayerAnswerProps`)
- Create : `src/formats/classement/order-state.ts` (fonctions pures)
- Modify : `src/formats/ui.tsx` (affichage télé), `src/formats/player-ui.tsx` (`PLAYER_ANSWER.classement`)
- Test : `tests/formats/classement-order-state.test.ts`

**Interfaces :**
- Consumes :
  - Task 1 (`publicView`, `countWellPlaced`, `parseOrder`) ;
  - `round.team` (`deadline`, `answered`, `results`) ;
  - `Countdown` et `useRemaining` (`src/components/Countdown.tsx`), avec l'heure serveur ;
  - `TeamView` ;
  - le modèle de « pending » de `src/formats/comparaison/PlayerAnswer.tsx`.
- Produces : `moveItem(order: string[], index: number, delta: -1 | 1): string[]` et `displayedOrder(ids: string[], myTeamAnswer: string | null, local: string[] | null): string[]`. Une réponse d'équipe invalide ou périmée (ids différents) retombe sur l'ordre mélangé.

**Télé :**
- **Étape 0 :** la consigne (48 px ou plus) et la grille des éléments mélangés, avec vignette et nom.
- **Étape 1 :**
  - la même grille ;
  - le compte à rebours ;
  - les pastilles des équipes qui ont répondu ;
  - « Vote terminé » si la manche est fermée sans résultats.
- **Étapes 2 à n + 1 :**
  - les rangs 1 à n dans le bon ordre ;
  - les rangs révélés montrent la vignette, le nom et la valeur avec l'unité (`formatDisplayNumber`) ;
  - les autres affichent « ? » ;
  - le dernier rang révélé apparaît en `tv-fade-in`.
- **Étape n + 2 :**
  - le classement complet ;
  - pour chaque équipe, une pastille avec « x / n », via `countWellPlaced` sur `results[].answer` ;
  - « Pas de réponse » pour une équipe sans réponse.
- **Mise en page :** 10 éléments en 2 colonnes de 5, au maximum, sans défilement.

**Téléphone :**
- l'ordre affiché vient de `displayedOrder` ;
- chaque ligne a un rang, une vignette, un nom, et des boutons ▲ ▼ désactivés aux extrémités ;
- chaque déplacement modifie l'ordre local, puis l'envoie après 400 ms sans action ;
- l'ordre local gagne pendant l'envoi, puis le téléphone suit `myTeamAnswer` (même règle que la Comparaison) ;
- les boutons sont désactivés quand la manche est fermée ou que le temps est écoulé ;
- mentions affichées : « Classement de ton équipe », et le compte à rebours.

- [ ] **Step 1 : écrire les tests de `moveItem` et de `displayedOrder`.** Cas à couvrir :
  - aux bornes ;
  - réponse d'équipe valide ;
  - réponse invalide ;
  - ordre local prioritaire.
- [ ] **Step 2 : implémenter.**
- [ ] **Step 3 : lancer** `npx tsc --noEmit && npm run lint && npm test && npm run build`. Attendu : tout passe.
- [ ] **Step 4 : commit** : `feat(classement): écran télé et réponse téléphone`

### Task 3 : Atelier Classement

**Files :**
- Create : `src/formats/classement/EditorForm.tsx` (`EditorProps`)
- Create : `src/formats/classement/Preview.tsx`
- Delete : `src/formats/classement/Placeholder.tsx`
- Modify : `src/formats/ui.tsx`, `README.md` (« Formats disponibles : Swap Face, Drapeaux, Comparaison, Classement »)

**Formulaire :**
- **Champs :**
  - consigne, avec le texte d'exemple « Du plus ancien au plus récent » ;
  - sens : « valeurs croissantes » ou « valeurs décroissantes » ;
  - unité ;
  - durée (60 par défaut) ;
  - de 4 à 10 éléments, avec 4 éléments vides au départ. Chaque élément a un `id` généré (6 caractères `[a-z0-9]`, unique), un nom, une valeur (`parseNumber`, virgule française acceptée), une source obligatoire, une anecdote facultative et une image (`ImageSourcePicker` et la recherche Wikimedia, comme `src/formats/comparaison/EditorForm.tsx`, avec une clé stable par `id`) ;
  - note, points, aperçu et « Enregistrer la question ».
- **Comportement :**
  - `noValidate` ;
  - erreurs en français ;
  - enregistrement bloqué pendant un envoi d'image.

**Aperçu :** les étapes 0, 2 et n + 2, avec un faux `round` sans équipe.

- [ ] **Step 1 : implémenter.**
- [ ] **Step 2 : lancer** `npx tsc --noEmit && npm run lint && npm test && npm run build`. Attendu : tout passe.
- [ ] **Step 3 : commit** : `feat(classement): formulaire de l'atelier`
