# Format Drapeaux et branchement multi-format : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :**
- ajouter le format de rapidité **Drapeaux**, avec drapeau et variantes de nom automatiques à partir du pays ;
- rendre l'atelier, l'écran télé et l'édition multi-format.

**Architecture :**
- **Données :** une liste de pays fixe et testée (`src/lib/countries.ts`).
- **Définition du format :** une nouvelle définition `drapeaux`, qui reprend l'interface `FormatDef`, avec en plus un `summary` par format.
- **Branchement côté client :** un registre (`src/formats/ui.tsx`) qui associe à chaque format son affichage télé et son formulaire.
- **Moteur et téléphone :** inchangés, car c'est une épreuve de rapidité.

**Tech Stack :** Next.js 16.5, React 19, Tailwind 4, TypeScript strict, zod 4, Vitest 5. Aucune nouvelle dépendance.

**Spec :** `docs/superpowers/specs/2026-12-04-format-drapeaux-design.md` (mécanique : `docs/superpowers/specs/2026-12-03-ledarddor-design.md` §9.2)

## Global Constraints

- **Next.js 16 :** il diffère de ce que tu connais. Lis le guide pertinent sous `node_modules/next/dist/docs/` avant d'écrire une page. Les params et searchParams sont des Promise. Pas de `export const dynamic`. Les pages serveur font `await connection()` puis `await requireHost()`, comme les pages existantes de l'atelier.
- **Dépendances :** aucune nouvelle dépendance npm, aucune nouvelle variable d'environnement.
- **Tests :** `tests/**/*.test.ts`, environnement `node`. Seules les fonctions pures sont testées.
- **Langue :** tout le texte visible est en français.
- **Écran télé :**
  - lisible à 4 m (textes de 48 px minimum, comme le Swap Face) ;
  - n'animer que `transform`/`opacity` (classe existante `tv-fade-in`) ;
  - la télé tient sans défilement.
- **Contenu Drapeaux** (exact) :

  ```ts
  { countryCode: string; country: string; aliases: string[]; flagImage: string; anecdote?: string; note?: string }
  ```

  - `countryCode` : ISO 3166-1 alpha-2 en minuscules, ou `''` pour un drapeau personnalisé ;
  - `country` et `flagImage` : non vides après trim.
- **Étapes Drapeaux :**
  - nombre d'étapes : `steps: 3` ;
  - rapidité : `speed: { openStep: 0, revealStep: 1 }` ;
  - réponses acceptées : `[country, ...aliases]`.
- **Ce que la télé voit (`publicView`), en liste blanche :**
  - étape 0 : `{ flagImage }` ;
  - à partir de l'étape 1 : + `country` ;
  - à partir de l'étape 2 : + `anecdote`, si elle n'est pas vide.
  - Jamais `aliases`, `note` ni `countryCode`.
- **Source des drapeaux :** `https://flagcdn.com/w1280/<code>.png`. L'image est recopiée dans notre stockage à la création, via les fonctions client existantes `fetchViaServer` puis `uploadImage` (`src/client/image-tools.ts`).
- **Répertoire du travail :** la branche courante, en place.

## Review Focus

1. **Variantes de saisie d'un pays :** une saisie avec accents ou tirets manquants, ou une variante courante (« Etats Unis », « USA », « Hollande », « Kirghizstan », « RDC »), est reconnue. Test en Task 1.
2. **Pays inconnu ou drapeau personnalisé :** on peut enregistrer avec `countryCode: ''`, un nom tapé et une image collée. Test du schéma en Task 2.
3. **Fuite de la réponse :** à l'étape 0, la télé et les téléphones ne reçoivent ni le nom, ni les variantes, ni le code pays. Test en Task 2.
4. **Drapeau à fond transparent** (Népal, entre autres) : il ne devient pas noir une fois converti en JPEG. `resizeImage` peint un fond blanc (Task 3), vérifiable en relecture.
5. **Format inconnu dans l'URL** (`?format=xyz`) ou question d'un format sans affichage : 404, et aucun plantage. Task 4, en relecture.

---

### Task 1 : Liste des pays et recherche

**Files :**
- Create : `src/lib/countries.ts`
- Test : `tests/lib/countries.test.ts`

**Interfaces :**
- Consumes : `normalizeAnswer` de `@/lib/matching`.
- Produces :
  - `export interface Country { code: string; name: string; aliases: string[] }`
  - `export const COUNTRIES: readonly Country[]` : les 193 États membres de l'ONU, plus le Vatican (`va`), la Palestine (`ps`), le Kosovo (`xk`) et Taïwan (`tw`). Les noms sont en français usuel (« Allemagne », « Royaume-Uni »). Les `aliases` donnent les variantes courantes : graphie alternative, ancien nom, sigle usuel.
  - `export function findCountry(query: string): Country | null` : cherche une égalité exacte après `normalizeAnswer`, sur le nom ou un alias.
  - `export function suggestCountries(prefix: string, limit = 8): Country[]` : les pays dont le nom ou un alias normalisé commence par le préfixe normalisé, triés par nom. Un préfixe vide donne `[]`.
  - `export function flagSourceUrl(code: string): string` = `https://flagcdn.com/w1280/${code}.png`

- [ ] **Step 1 : écrire les tests qui échouent** (`tests/lib/countries.test.ts`)
  - **Liste :**
    - `COUNTRIES.length` ≥ 197 ;
    - les codes sont uniques et respectent tous `/^[a-z]{2}$/` ;
    - il n'y a aucun doublon de nom normalisé, ni entre noms, ni entre alias.
  - **`findCountry`, exemples à respecter :**

    | Saisie | Code attendu |
    |---|---|
    | `'France'`, `'  france '` | `fr` |
    | `'Etats Unis'`, `'USA'` | `us` |
    | `'Hollande'`, `'Pays-Bas'` | `nl` |
    | `'Kirghizstan'`, `'Kirghizistan'` | `kg` |
    | `'cote d ivoire'` | `ci` |
    | `'Birmanie'`, `'Myanmar'` | `mm` |
    | `'Biélorussie'`, `'Bélarus'` | `by` |
    | `'RDC'`, `'République démocratique du Congo'` | `cd` |
    | `'Congo'` | `cg` |
    | `'Royaume Uni'` | `gb` |
    | `'Tchéquie'`, `'République tchèque'` | `cz` |
    | `'Eswatini'`, `'Swaziland'` | `sz` |
    | `'Macédoine du Nord'` | `mk` |
    | `'Atlantide'` | `null` |

  - **`suggestCountries` :**
    - `suggestCountries('alle')` contient `de` ;
    - `suggestCountries('')` donne `[]` ;
    - le résultat compte au plus 8 éléments par défaut.
  - **`flagSourceUrl` :** `flagSourceUrl('fr')` donne `'https://flagcdn.com/w1280/fr.png'`.
- [ ] **Step 2 : lancer** `npx vitest run tests/lib/countries.test.ts`. Attendu : ÉCHEC (module introuvable).
- [ ] **Step 3 : implémenter** `src/lib/countries.ts`.
- [ ] **Step 4 : lancer** `npx vitest run tests/lib/countries.test.ts`. Attendu : SUCCÈS. Puis `npx tsc --noEmit`. Attendu : aucune erreur.
- [ ] **Step 5 : commit** : `feat(drapeaux): liste des pays et recherche`

### Task 2 : Définition du format Drapeaux, `summary` et validation multi-format

**Files :**
- Modify : `src/formats/types.ts`
  - `FormatId = 'swap-face' | 'drapeaux'` ;
  - ajouter à `FormatDef<C>` : `summary(content: C): string`.
- Modify : `src/formats/swap-face/definition.ts`
  - `summary: (c) => c.swappedNames.join(' / ')`.
- Create : `src/formats/drapeaux/definition.ts`
- Modify : `src/formats/registry.ts`
  - enregistrer `drapeaux` ;
  - ajouter `export const FORMAT_IDS: readonly FormatId[]` ;
  - ajouter `export function isFormatId(v: unknown): v is FormatId`.
- Modify : `src/server/atelier-input.ts`
  - `format: z.enum(['swap-face', 'drapeaux'])` ;
  - un test vérifie que cette liste et `FORMAT_IDS` sont identiques.
- Test : `tests/formats/drapeaux.test.ts`, et `tests/server/atelier-input.test.ts` (modifié).

**Interfaces :**
- Produces :
  - `export interface DrapeauxContent` : la forme exacte des Global Constraints ;
  - `export const drapeaux: FormatDef<DrapeauxContent>`, avec `id: 'drapeaux'` et `label: 'Drapeaux'` ;
  - `hostView` : `{ answer: [country, ...aliases].join(' / '), notes: note }` ;
  - `summary` : `country` ;
  - `isFormatId`, `FORMAT_IDS`.

- [ ] **Step 1 : écrire les tests qui échouent** (`tests/formats/drapeaux.test.ts`)
  - **Schéma :**
    - il accepte `{countryCode:'fr', country:'France', aliases:[], flagImage:'a.jpg'}` ;
    - il accepte aussi `countryCode: ''` (drapeau personnalisé) ;
    - il refuse un `country` vide ou fait d'espaces, un `flagImage` vide et un `countryCode` `'FRA'`.
  - **Réponses acceptées :** `speed.acceptedAnswers` vaut `['France','République française']` quand `aliases` vaut `['République française']`.
  - **Rien ne fuit à l'étape 0 :** `publicView(c, 0)` vaut exactement `{ flagImage: 'a.jpg' }`.
  - **Étape 1 :** `publicView(c, 1)` contient `country`, et ni `aliases`, ni `note`, ni `countryCode`.
  - **Étape 2 :**
    - avec une anecdote : `publicView(c, 2)` contient `anecdote` ;
    - avec une anecdote vide : pas de clé `anecdote`.
  - **`summary` et `hostView` :** `summary(c)` vaut `'France'`, et `hostView(c).answer` vaut `'France / République française'`.
  - **Registre :** `getFormat('drapeaux').steps` vaut 3, `isFormatId('drapeaux')` vaut vrai et `isFormatId('xyz')` vaut faux.
  - **Validation multi-format :** dans `tests/server/atelier-input.test.ts`, `SaveQuestionInput` accepte `format: 'drapeaux'`, et l'énumération correspond à `FORMAT_IDS`.
- [ ] **Step 2 : lancer** les deux fichiers de test. Attendu : ÉCHEC.
- [ ] **Step 3 : implémenter** selon les Interfaces. `publicView` est une liste blanche explicite par étape, comme dans le Swap Face : jamais de `...content`.
- [ ] **Step 4 : lancer** `npm test && npx tsc --noEmit`. Attendu : tout passe, et `tsc` signale chaque usage de `FormatDef` à compléter (corrige-les).
- [ ] **Step 5 : commit** : `feat(drapeaux): définition du format et validation multi-format`

### Task 3 : Interface Drapeaux (écran télé, aperçu, formulaire)

**Files :**
- Create : `src/formats/drapeaux/ScreenView.tsx`
- Create : `src/formats/drapeaux/Preview.tsx`
- Create : `src/formats/drapeaux/EditorForm.tsx`
- Modify : `src/client/media.ts`, dans `resizeImage` : peindre un fond blanc (`fillRect`) avant `drawImage`, pour que la transparence ne devienne pas noire en JPEG.

**Interfaces :**
- Consumes :
  - `drapeaux`, `DrapeauxContent` (Task 2) ;
  - `findCountry`, `suggestCountries`, `flagSourceUrl`, `COUNTRIES` (Task 1) ;
  - `fetchViaServer`, `uploadImage` (`@/client/image-tools`) ;
  - `ImageSourcePicker` (`@/formats/swap-face/ImageSourcePicker`) ;
  - `mediaUrl` ;
  - `saveQuestion` (`@/app/atelier/actions`) ;
  - `validateQuestionContent` ;
  - `btn`, `field` (`@/components/AtelierShell`).
- Produces :
  - **`ScreenView({ view, round, teams })`** : mêmes props que `src/formats/swap-face/ScreenView.tsx`.
    - Le drapeau est affiché en entier (`object-contain`) sur une carte claire, en grand, environ 60vh de haut à l'étape 0.
    - Le bandeau de l'équipe gagnante suit le même modèle que le Swap Face.
    - `country` est affiché en `text-7xl` or (`#B8864B`, la couleur actuelle).
    - `anecdote` est en `text-4xl`, sur 3 lignes au plus, avec le drapeau réduit.
  - **`Preview({ content })`** : les 3 étapes, comme `src/formats/swap-face/Preview.tsx`.
  - **`EditorForm({ themeId, questionId?, initial?, initialPoints? })`** : mêmes props que le formulaire Swap Face. Champs :
    1. **« Pays »**, un champ texte avec `<datalist>` alimentée par `suggestCountries`. Quand `findCountry` reconnaît la saisie :
       - `countryCode`, `country` (le nom officiel de la liste) et `aliases` sont remplis ;
       - le drapeau est importé automatiquement : `fetchViaServer(flagSourceUrl(code))`, puis `uploadImage(blob, `${code}.png`)`, puis `flagImage`. Pendant l'import, « Import du drapeau… » s'affiche (`role="status"`), et une erreur s'affiche avec `role="alert"`.
       - Si la saisie n'est pas reconnue, `countryCode` vaut `''` et `country` reprend la saisie.
    2. **« Variantes acceptées »**, une par ligne (textarea), modifiables.
    3. **« Drapeau »** : un aperçu, plus un `ImageSourcePicker` qui permet de le remplacer, avec le libellé « Ou colle ton propre drapeau ».
    4. **« Anecdote (affichée à la fin) »**, puis la note privée et les points.
    5. Un `Preview`, l'affichage des erreurs, et le bouton **« Enregistrer la question »**. La validation et l'enregistrement suivent le formulaire Swap Face (`validateQuestionContent('drapeaux', …)`, puis `saveQuestion({ format: 'drapeaux', … })`, puis retour au thème).

    En édition, tout est pré-rempli et la recherche automatique ne réimporte pas le drapeau tant que le pays ne change pas.

- [ ] **Step 1 : implémenter** les trois composants et la modification de `resizeImage`.
- [ ] **Step 2 : lancer** `npx tsc --noEmit && npm run lint && npm test`. Attendu : tout passe.
- [ ] **Step 3 : commit** : `feat(drapeaux): écran, aperçu et formulaire assisté`

### Task 4 : Branchement multi-format (atelier, édition, écran télé)

**Files :**
- Create : `src/formats/ui.tsx` (`'use client'`) :

  ```ts
  export const FORMAT_UI: Record<FormatId, { ScreenView: ComponentType<ScreenViewProps>; EditorForm: ComponentType<EditorProps> }>
  ```

  Les types `ScreenViewProps` et `EditorProps` sont exportés depuis `src/formats/types.ts` et partagés par les deux formats.
- Modify : `src/app/ecran/[code]/screen.tsx`, pour afficher `FORMAT_UI[cur.view.format].ScreenView`.
- Modify : `src/app/atelier/questions/new/page.tsx` :
  - lire `searchParams.format` ;
  - si `isFormatId` le refuse, `notFound()` ;
  - si la valeur est absente, prendre `'swap-face'` ;
  - le titre devient « Nouvelle question {label} » ;
  - afficher `FORMAT_UI[format].EditorForm`.
- Modify : `src/app/atelier/questions/[id]/page.tsx`, pour ouvrir le formulaire du format de la question (`q.format`).
- Modify : `src/app/atelier/themes/[id]/page.tsx` :
  - chaque ligne affiche le libellé du format suivi de `getFormat(q.format).summary(q.content)`, protégé par un `try` qui se rabat sur « Question » ;
  - un bouton « Nouvelle question {label} » par format de `FORMATS` (`/atelier/questions/new?theme=<id>&format=<id>`).
- Modify : `README.md`, une ligne « Formats disponibles : Swap Face, Drapeaux ».

**Interfaces :**
- Consumes : `FORMATS`, `getFormat`, `isFormatId` (Task 2) ; les deux formulaires et les deux affichages télé.

- [ ] **Step 1 : implémenter.** Les composants de format restent importés uniquement via `FORMAT_UI`. Les pages serveur peuvent rendre ces composants client.
- [ ] **Step 2 : lancer** `npx tsc --noEmit && npm run lint && npm test && npm run build`. Attendu : tout passe.
- [ ] **Step 3 : commit** : `feat(atelier): branchement multi-format (Drapeaux)`
