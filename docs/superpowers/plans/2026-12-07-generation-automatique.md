# Génération automatique des pages — plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Boutons « Générer » / « Changer » dans l'atelier (Drapeaux, Mémoire, Orthographe, Classement, Comparaison) et « Ajouter 5 mots » en direct, nourris par une base de référence versionnée.

**Architecture:** Un script (`scripts/build-reference.ts`) construit des fichiers JSON (`src/data/reference/`) depuis Wikidata/Wikipédia et des listes rédigées à la main. Des générateurs purs (`src/lib/generate/`) tirent dans ces données en excluant la banque existante. Une route hôte copie les images dans le stockage et renvoie un contenu prêt pour les formulaires existants.

**Tech Stack:** Next.js 16.5 (lire `node_modules/next/dist/docs/` avant d'écrire une route), React 19, TS strict, zod, Supabase, vitest, `tsx` pour les scripts.

**Spec:** `docs/superpowers/specs/2026-12-07-generation-automatique-design.md`

## Global Constraints

- **Ne rien commiter** : l'utilisateur teste puis valide. Les étapes « Commit » sont remplacées par « laisser non commité ».
- Toujours écrire les textes d'interface et les commentaires en français.
- Aucun appel réseau dans les tests ; aucun fichier image dans le repo ; aucune écriture Supabase par le script de construction.
- Rien n'interroge Wikidata au clic : seules les données de `src/data/reference/` servent à la génération.
- Animaux : **toujours le poids le plus élevé** parmi les valeurs connues.
- Images : URL directe `https://upload.wikimedia.org/...` en miniature 800 px, résolue au moment de la construction ; copiée dans le bucket `media` au moment de la génération.
- `source` des éléments Classement/Comparaison : URL `https://fr.wikipedia.org/wiki/...` (le schéma exige `^https?://\S+$`).
- Limites des schémas existants : visages 4–30, mots ≤ 60 (≤ 60 caractères chacun), classement 4–10 éléments, comparaison 1–10 paires, ids classement/juste prix `^[a-z0-9]{6}$`.
- Jamais de doublon avec la banque de questions (pays, noms de visages, mots, éléments).
- Commandes hôte atomiques via `commitIfChanged` / `touchGame`, comme les autres.
- Vérification de fin de tâche : `npx tsc --noEmit -p .`, `npx eslint <fichiers touchés>`, `npx vitest run`.

## Review Focus

1. Banque presque épuisée (ex. 195 pays déjà utilisés sur 197) : la génération renvoie une erreur claire en français, pas un tirage incomplet ni une boucle infinie.
2. Une image qui ne se copie pas (404, timeout) : l'élément est remplacé par un autre tirage, le reste du lot n'échoue pas.
3. « Changer » sur un classement : la nouvelle valeur ne doit être ni égale ni trop proche des autres (espacement ≥ ×1,1 (ramené de ×1,25 à la demande de l'utilisateur) conservé).
4. « Ajouter 5 mots » sur une liste à 58 mots : on s'arrête à 60, message si plus rien à ajouter ; double clic = un seul ajout (`expected`).
5. Liste orthographe épuisée avec égalité : après l'ajout, le duel repart (`exhausted` redevient faux) sans perdre l'historique.

---

## File Structure

| Fichier | Rôle |
|---|---|
| `src/data/reference/types.ts` | Types + schémas zod des entrées de référence |
| `src/data/reference/{people,animals,monuments,fictional,words}.json` | Données générées |
| `src/data/reference/index.ts` | Chargement typé (serveur seulement, `import 'server-only'`) |
| `scripts/reference/wikidata.ts` | Client SPARQL (pagination, pause, reprise via `scripts/.cache/`) + parseurs purs |
| `scripts/reference/wikipedia.ts` | Résolution d'image (pageimages, `pilicense=any` sur en.wikipedia) |
| `scripts/reference-seeds/{animals,fictional,characters,words}.ts` | Listes rédigées à la main |
| `scripts/build-reference.ts` | Orchestration, validation, écriture des JSON |
| `src/lib/generate/random.ts` | Tirages : `shuffle`, `weightedSample` (aléa injectable) |
| `src/lib/generate/{drapeaux,faces,words,ranking,pairs}.ts` | Générateurs purs |
| `src/lib/generate/exclusions.ts` | Déduit les exclusions d'une liste de `QuestionRow` |
| `src/server/copy-image.ts` | `copyImageToMedia(url)` : `fetchRemoteImage` + upload bucket `media` |
| `src/app/api/host/generate/route.ts` | Générer un contenu ou un seul élément |
| `src/app/api/host/generate/drapeaux/route.ts` | Créer une page de 6 questions Drapeaux |
| `src/client/generate.ts` | Appels client des deux routes |
| `src/formats/GenerateBar.tsx` | Barre « Générer » au-dessus du formulaire |
| `.gitignore` | `scripts/.cache/` |

---

### Task 1: Types de la base de référence et validation des données

**Files:**
- Create: `src/data/reference/types.ts`, `src/data/reference/index.ts`, les 5 JSON initialisés à `[]`
- Test: `tests/data/reference.test.ts`

**Interfaces:**
- Produces:
  ```ts
  export type PeopleCategory = 'cinema' | 'musique' | 'sport' | 'tele' | 'politique-histoire' | 'manga' | 'jeu-video' | 'dessin-anime' | 'autre'
  export interface RefPerson { id: string; name: string; category: PeopleCategory; fame: number; image: string }
  export interface RefAnimal { id: string; name: string; weightKg: number; source: string; image: string }
  export interface RefMonument { id: string; name: string; heightM: number; country: string; source: string; image: string }
  export interface RefFictional { id: string; name: string; heightM: number; work: string; source: string; image: string }
  export interface RefWord { word: string; level: 1 | 2 | 3 | 4 | 5; def: string }
  export const refSchemas: { people; animals; monuments; fictional; words } // z.array(...) de chaque type
  export const MIN_COUNTS = { people: 3000, animals: 300, monuments: 300, fictional: 200, words: 600 }
  // index.ts
  export function loadReference(): { people: RefPerson[]; animals: RefAnimal[]; monuments: RefMonument[]; fictional: RefFictional[]; words: RefWord[] }
  ```
  `id` = QID Wikidata (`^Q\d+$`) ou `seed:<slug>` pour une entrée sans QID. `image` commence par `https://upload.wikimedia.org/`. `fame` = nombre de liens Wikipédia (≥ 0).

- [ ] **Step 1: Write the failing test** — `tests/data/reference.test.ts` :
  - `each dataset matches its schema` : `refSchemas[k].safeParse(loadReference()[k]).success === true` pour les 5 jeux.
  - `ids and names are unique per dataset` (noms comparés via `normalizeAnswer`).
  - `datasets reach their minimum size` : `it.skipIf(process.env.REF_EMPTY === '1')` — compte ≥ `MIN_COUNTS[k]`.
  - `schemas reject bad entries` : un animal `weightKg: 0`, une image `http://exemple.com/a.jpg`, un mot `level: 6`, un mot de 61 caractères → `success === false`.
- [ ] **Step 2:** `npx vitest run tests/data/reference.test.ts` → FAIL (module absent).
- [ ] **Step 3:** Implémenter les types, schémas (valeurs > 0, mot ≤ 60 caractères, déf ≤ 200), `loadReference` (imports JSON statiques), JSON vides.
- [ ] **Step 4:** Relancer → PASS sauf le test de taille (FAIL attendu jusqu'à la tâche 3 ; le lancer avec `REF_EMPTY=1` pour vérifier le reste).
- [ ] **Step 5:** Laisser non commité.

### Task 2: Clients Wikidata / Wikipédia du script (parseurs purs)

**Files:**
- Create: `scripts/reference/wikidata.ts`, `scripts/reference/wikipedia.ts`, ajouter `scripts/.cache/` à `.gitignore`
- Test: `tests/scripts/reference-parsers.test.ts` (fixtures JSON écrites dans le test)

**Interfaces:**
- Produces:
  ```ts
  export function toMeters(amount: number, unitQid: string): number | null   // Q11573 m, Q174728 cm, Q3710 pied, Q11570 kg→null
  export function toKg(amount: number, unitQid: string): number | null       // Q11570 kg, Q41803 g, Q191118 tonne, Q100995 livre
  export function maxMassByItem(rows: { item: string; amount: number; unit: string }[]): Map<string, number>  // poids le plus élevé
  export function categoryOf(occupations: string[]): PeopleCategory           // table QID occupation → catégorie, défaut 'autre'
  export function commonsThumbUrl(fileName: string, width = 800): string      // URL upload.wikimedia.org/.../thumb/a/ab/<f>/800px-<f>
  export async function sparql(query: string, opts: { cacheKey: string; fetchFn?: typeof fetch }): Promise<Record<string, string>[]>
  export async function pageImage(title: string, lang: 'fr' | 'en', fetchFn?: typeof fetch): Promise<string | null>  // pilicense=any, pithumbsize=800
  ```
  `sparql` : en-tête `User-Agent: ledarddor-reference-builder/1.0`, pause 1,5 s entre requêtes, 3 essais avec attente croissante sur 429/5xx, résultat mis en cache dans `scripts/.cache/<cacheKey>.json` (relance = pas de requête).

- [ ] **Step 1: Write the failing tests** :
  - `toKg(10.1, 'Q191118') === 10100`, `toKg(188, 'Q11570') === 188`, `toMeters(330, 'Q11573') === 330`, `toMeters(1, 'Q11570') === null`.
  - `maxMassByItem([{item:'Q140',amount:188,unit:'Q11570'},{item:'Q140',amount:1.65,unit:'Q11570'},{item:'Q140',amount:126,unit:'Q11570'}]).get('Q140') === 188`.
  - `categoryOf(['Q33999']) === 'cinema'` (acteur), `categoryOf(['Q937857']) === 'sport'` (footballeur), `categoryOf(['Q177220']) === 'musique'` (chanteur), `categoryOf([]) === 'autre'`.
  - `commonsThumbUrl('Lion waiting in Namibia.jpg')` commence par `https://upload.wikimedia.org/wikipedia/commons/thumb/` et finit par `/800px-Lion_waiting_in_Namibia.jpg` (chemin md5 : `crypto.createHash('md5')` sur le nom avec `_`).
  - `sparql` avec un `fetchFn` simulé qui renvoie 429 puis 200 → résultat parsé, 2 appels ; second appel avec la même `cacheKey` → 0 appel.
- [ ] **Step 2:** `npx vitest run tests/scripts/reference-parsers.test.ts` → FAIL.
- [ ] **Step 3:** Implémenter (pause injectable pour que les tests ne dorment pas).
- [ ] **Step 4:** Relancer → PASS.
- [ ] **Step 5:** Laisser non commité.

### Task 3: Listes manuelles + script de construction + données

**Files:**
- Create: `scripts/reference-seeds/animals.ts` (`{ name, weightKg, wiki }[]`, ≥ 150 animaux connus, poids adulte le plus élevé), `scripts/reference-seeds/fictional.ts` (`{ name, heightM, work, wiki }[]`, ≥ 200 : géants, robots, monstres, héros… ex. Godzilla, Optimus Prime, Hulk, Gandalf, Totoro), `scripts/reference-seeds/characters.ts` (`{ name, category: 'manga' | 'jeu-video' | 'dessin-anime', wiki }[]`, ≥ 300 personnages très connus en France), `scripts/reference-seeds/words.ts` (`RefWord[]`, ≥ 600 mots français, 5 niveaux à peu près égaux, du courant « maison » au redoutable « chrysanthème », « anticonstitutionnellement »), `scripts/build-reference.ts`
- Modify: `package.json` (script `"build:reference": "tsx scripts/build-reference.ts"`), les 5 JSON
- Test: `tests/data/reference.test.ts` (test de taille désormais actif)

**Interfaces:**
- Consumes: Task 1 (types, schémas), Task 2 (clients).
- Produces: les 5 JSON remplis.

Règles de construction :
- Personnes : humains (`P31 Q5`) avec image `P18` et article fr.wikipedia, triés par nombre de liens, les 3 500 premiers ; nom = libellé fr ; catégorie via `categoryOf(P106)`. Plus `characters.ts` (image via `pageImage(wiki, 'en')`, `fame` = liens Wikipédia de l'article). Requêtes découpées (par tranche de liens ou par occupation) pour éviter les 504.
- Animaux : taxons avec masse `P2067` et article fr, poids = `maxMassByItem` ; fusion avec `animals.ts` (la liste manuelle gagne en cas de doublon) ; image `P18` sinon `pageImage(fr)`.
- Monuments : bâtiments / structures / monuments avec hauteur `P2048` et article fr, filtrés par notoriété (≥ 15 liens), hauteur en mètres via `toMeters`, pays = libellé fr de `P17`.
- Personnages fictifs avec taille : `fictional.ts` seulement, images via `pageImage`.
- Toute entrée sans image ou invalide pour son schéma est écartée et comptée ; le script affiche les comptes par jeu et **échoue** si un jeu est sous `MIN_COUNTS`.

- [ ] **Step 1:** Écrire les 4 listes manuelles (`wiki` = titre d'article Wikipédia exact, fr pour animaux/fictifs, en pour les personnages de `characters.ts`).
- [ ] **Step 2:** Écrire `build-reference.ts`, lancer `npm run build:reference` (réseau : plusieurs minutes, relançable grâce au cache).
- [ ] **Step 3:** Vérifier les comptes affichés ≥ `MIN_COUNTS` ; contrôler à la main un échantillon : Lion ≈ 250 kg (max), Tour Eiffel ≈ 330 m, Zinédine Zidane = sport, Goku = manga avec image.
- [ ] **Step 4:** `npx vitest run tests/data/reference.test.ts` → PASS (test de taille compris).
- [ ] **Step 5:** Laisser non commité.

### Task 4: Générateurs purs

**Files:**
- Create: `src/lib/generate/random.ts`, `drapeaux.ts`, `faces.ts`, `words.ts`, `ranking.ts`, `pairs.ts`, `exclusions.ts`
- Test: `tests/lib/generate.test.ts` (petits jeux de données écrits dans le test, aléa déterministe `seeded(42)`)

**Interfaces:**
- Consumes: Task 1 (types), `COUNTRIES` (`src/lib/countries.ts`), `normalizeAnswer`, `QuestionRow` (`src/server/atelier.ts`).
- Produces :
  ```ts
  export class NotEnoughError extends Error {}   // message français : « Plus assez de … inédits dans la base. »
  export type Rand = () => number
  export function seeded(seed: number): Rand
  export function weightedSample<T>(items: T[], n: number, weight: (t: T) => number, rand: Rand): T[]  // sans remise
  export function pickCountries(used: Set<string>, rand: Rand, n = 6): Country[]
  export function pickFaces(people: RefPerson[], o: { categories: PeopleCategory[] | 'all'; count?: number; exclude: Set<string> }, rand: Rand): RefPerson[]
  export function pickWords(words: RefWord[], o: { count?: number; exclude: Set<string> }, rand: Rand): RefWord[]
  export function pickHarderWords(words: RefWord[], o: { fromLevel: number; count?: number; exclude: Set<string> }, rand: Rand): RefWord[]
  export interface Measured { id: string; name: string; value: number; source: string; image: string }
  export type RankingSet = 'animaux-poids' | 'monuments-hauteur' | 'fictifs-taille'
  export function pickRanking(pool: Measured[], o: { count?: number; exclude: Set<string> }, rand: Rand): Measured[]
  export function replaceInRanking(pool: Measured[], current: Measured[], index: number, rand: Rand): Measured
  export type PairSet = 'hauteurs' | 'poids'
  export function pickPairs(pool: Measured[], o: { count?: number; exclude: Set<string> }, rand: Rand): [Measured, Measured][]
  export function bankExclusions(questions: QuestionRow[]): { countries: Set<string>; faces: Set<string>; words: Set<string>; measured: Set<string> }
  ```
  Exclusions comparées en `normalizeAnswer(name)` (codes pays en minuscules). `measured` = noms des éléments Classement/Comparaison existants.

- [ ] **Step 1: Write the failing tests** :
  - `pickCountries` : 6 codes distincts, aucun de `used` ; `used` contenant 192 codes → `NotEnoughError`.
  - `pickFaces` : 20 distincts, aucun exclu ; avec `'all'`, aucune catégorie > 8 sur 20 (si le pool le permet) ; `categories: ['sport']` → tous sport ; pondération : sur 1 000 tirages de 1 parmi {fame 100, fame 1}, le premier sort > 900 fois.
  - `pickWords` : 20 mots, niveaux croissants, exactement 4 par niveau ; `pickHarderWords({fromLevel: 4, count: 5})` → 5 mots de niveau ≥ 4, hors exclusions ; épuisé → `NotEnoughError`.
  - `pickRanking` : 5 éléments, triés par valeur croissante, chaque rapport consécutif ≥ 1,1 ; `replaceInRanking` renvoie un élément absent de `current` qui garde l'espacement ≥ 1,1 avec tous les autres.
  - `pickPairs` : 5 paires, rapport max/min ∈ [1,1 ; 1,5], aucun élément réutilisé.
  - `bankExclusions` sur une question drapeaux `{countryCode:'fr'}`, une duel visages `{faces:[{name:'Zinédine Zidane'}]}`, une orthographe `{words:['Chrysanthème']}` → contient `'fr'`, `'zinedine zidane'`, `'chrysantheme'`.
- [ ] **Step 2:** `npx vitest run tests/lib/generate.test.ts` → FAIL.
- [ ] **Step 3:** Implémenter. Répartition par catégorie : plafond `ceil(count × 0,4)` par catégorie en mode `'all'`. `pickWords` : `count / 5` par niveau (reste aux niveaux hauts). Classement : tirage aléatoire glouton avec espacement, 200 essais max puis `NotEnoughError`.
- [ ] **Step 4:** Relancer → PASS.
- [ ] **Step 5:** Laisser non commité.

### Task 5: Copie d'images et routes de génération

**Files:**
- Create: `src/server/copy-image.ts`, `src/app/api/host/generate/route.ts`, `src/app/api/host/generate/drapeaux/route.ts`, `src/client/generate.ts`
- Test: `tests/server/generate-route.test.ts` (logique extraite en fonctions testables avec dépendances injectées), `tests/server/copy-image.test.ts`

**Interfaces:**
- Consumes: Task 4, `fetchRemoteImage` (`src/server/remote-image.ts`), `validateUpload` (`src/server/media.ts`), `listQuestions` / `listThemes` / `createTheme` / `saveQuestion` (`src/server/atelier.ts`), `flagSourceUrl`, `loadReference`.
- Produces :
  ```ts
  // src/server/copy-image.ts
  export type MediaUploader = (bytes: Uint8Array, contentType: string, ext: string) => Promise<string>  // renvoie le chemin
  export async function copyImageToMedia(url: string, deps?: { fetchImage?: typeof fetchRemoteImage; upload?: MediaUploader }): Promise<string>
  // logique (src/server/generate.ts)
  export type GenerateRequest =
    | { kind: 'visages'; categories: PeopleCategory[] | 'all'; count?: number }
    | { kind: 'orthographe'; count?: number }
    | { kind: 'classement'; set: RankingSet; count?: number }
    | { kind: 'comparaison'; set: PairSet; count?: number }
  export type ReplaceRequest =
    | { kind: 'visages'; categories: PeopleCategory[] | 'all'; current: string[] }        // noms présents
    | { kind: 'orthographe'; level: number; current: string[] }
    | { kind: 'classement'; set: RankingSet; current: { name: string; value: number }[]; index: number }
    | { kind: 'comparaison'; set: PairSet; current: string[] }
  export async function generateContent(req: GenerateRequest, deps: GenDeps): Promise<DuelContent | ClassementContent | ComparaisonContent>
  export async function generateOne(req: ReplaceRequest, deps: GenDeps): Promise<{ name: string; image?: string; value?: number; source?: string; def?: string } | { pair: [ComparaisonItem, ComparaisonItem] }>
  export async function createDrapeauxPage(deps: GenDeps & { db: SupabaseClient }): Promise<{ questionIds: string[] }>
  // src/client/generate.ts
  export async function requestGenerate(req: GenerateRequest): Promise<unknown>
  export async function requestReplace(req: ReplaceRequest): Promise<unknown>
  export async function requestDrapeauxPage(): Promise<string[]>
  ```
  `GenDeps = { questions: QuestionRow[]; ref: ReturnType<typeof loadReference>; copy: (url: string) => Promise<string>; rand: Rand }`.
  Contenus par défaut : visages `{ variant:'visages', lives:1, seconds:30, faces }` ; orthographe `{ variant:'orthographe', lives:3, words, defs }` ; classement `{ prompt: 'Du plus léger au plus lourd' | 'Du plus petit au plus grand', direction:'asc', unit:'kg'|'m', seconds:60, items }` (ids 6 caractères `[a-z0-9]`) ; comparaison `{ prompt: 'Lequel est le plus grand ?' | 'Lequel est le plus lourd ?', direction:'max', unit, seconds:20, pairs }`. Chaque contenu passe `validateQuestionContent` avant d'être renvoyé.
  Images copiées 5 à la fois ; un échec de copie retire l'élément et tire un remplaçant (3 tentatives max par place, puis erreur française).
  Drapeaux : thème « Drapeaux » trouvé par nom (créé sinon), 6 questions `{ countryCode, country, aliases, flagImage }` (drapeau `flagSourceUrl(code)` copié), points 1.
  Routes : `requireHost`, corps validé par zod (`{ mode: 'generate' | 'replace', request }`), `NotEnoughError` → 409 `{ error }`, autres erreurs → `handleError`.

- [ ] **Step 1: Write the failing tests** :
  - `copyImageToMedia` avec `fetchImage` simulé (octets PNG) et `upload` espion → renvoie le chemin, `contentType 'image/png'` ; `fetchImage` en échec → lève.
  - `generateContent({kind:'visages', categories:'all'})` avec un `copy` qui échoue pour une URL → 20 visages quand même, l'élément en échec absent ; résultat valide pour le schéma `duel`.
  - `generateContent({kind:'classement', set:'animaux-poids'})` → valide pour le schéma `classement`, `unit 'kg'`, sources en `https://fr.wikipedia.org/wiki/`.
  - `createDrapeauxPage` avec un faux `db` : crée le thème une seule fois sur deux appels, 6 `saveQuestion`, pays absents de `questions`.
  - `NotEnoughError` remonte telle quelle (la route la traduit en 409).
- [ ] **Step 2:** `npx vitest run tests/server/generate-route.test.ts tests/server/copy-image.test.ts` → FAIL.
- [ ] **Step 3:** Implémenter (logique dans `src/server/generate.ts`, routes minces).
- [ ] **Step 4:** Relancer → PASS.
- [ ] **Step 5:** Laisser non commité.

### Task 6: Atelier — Générer, Changer, page de drapeaux

**Files:**
- Create: `src/formats/GenerateBar.tsx`
- Modify: `src/formats/ui.tsx` (`FormatEditor` : barre + remontage du formulaire), `src/formats/duel/EditorForm.tsx` (« Changer » par visage et par mot), `src/formats/classement/EditorForm.tsx` (« Changer » par élément), `src/formats/comparaison/EditorForm.tsx` (« Changer » par paire), `src/components/QuizEditor.tsx` (« Ajouter une page de 6 drapeaux »)

**Interfaces:**
- Consumes: Task 5 (`requestGenerate`, `requestReplace`, `requestDrapeauxPage`).
- Produces: `GenerateBar({ format, onContent }: { format: FormatId; onContent: (c: unknown) => void })` — options : Duel → choix Mémoire (catégories à cocher, « Tout » par défaut) ou Orthographe ; Classement → jeu de données (Animaux — poids / Monuments — hauteur / Personnages fictifs — taille) ; Comparaison → Hauteurs / Poids. Rendue pour `duel`, `classement`, `comparaison` seulement. Bouton « Générer » désactivé pendant l'appel, libellé « Génération… », erreur affichée en `role="alert"`.

Comportement :
- `FormatEditor` garde `generated` en état ; sur `onContent`, remonte `EditorForm` avec `key` incrémentée et `initial = generated`. Si le formulaire a déjà du contenu, `window.confirm('Remplacer le contenu actuel par une génération ?')`.
- « Changer » : petit bouton (↻ Changer) à côté de chaque élément ; remplace cet élément seul en place ; désactivé pendant l'appel.
- QuizEditor : le bouton appelle `requestDrapeauxPage`, ajoute les 6 questions à la fin des éléments (état local, à enregistrer comme d'habitude), et les ajoute à `choices` pour leur libellé.

- [ ] **Step 1:** Implémenter `GenerateBar` et le remontage dans `FormatEditor`.
- [ ] **Step 2:** Ajouter les boutons « Changer » dans les trois formulaires et le bouton Drapeaux dans `QuizEditor`.
- [ ] **Step 3:** `npx tsc --noEmit -p .` et `npx eslint` sur les fichiers touchés → propres.
- [ ] **Step 4:** Vérifier dans le navigateur (`npm run dev`, atelier → nouvelle question Duel → Générer Mémoire ; Classement → Animaux ; Comparaison → Hauteurs ; quiz → page de drapeaux) : contenu affiché, « Changer » remplace un seul élément, enregistrement accepté. Captures avec le script CDP existant.
- [ ] **Step 5:** Laisser non commité.

### Task 7: Duel orthographe — « Ajouter 5 mots » en direct

**Files:**
- Modify: `src/server/store.ts` (`updateQuestionContent`), `src/server/memory-store.ts`, `src/server/supabase-store.ts`, `src/server/game-service.ts` (commande `duelAddWords`), `src/app/api/host/games/[code]/action/route.ts` (schéma zod), `src/formats/duel/RemotePanel.tsx` (bouton)
- Test: `tests/server/game-service.test.ts`

**Interfaces:**
- Consumes: Task 4 (`pickHarderWords`, `bankExclusions` non requis ici : exclusions = mots déjà dans la question), `loadReference`.
- Produces:
  ```ts
  updateQuestionContent(questionId: string, content: unknown): Promise<void>   // GameStore
  | { type: 'duelAddWords'; expected: number }                                 // HostCommand
  ```
  Conditions : élément courant = duel `orthographe`, manche ouverte, pas de gagnant, `expected === history.length` ; sinon rien. Niveau de départ = niveau dans `words.json` du dernier mot de la liste (5 s'il est inconnu). Ajout de `min(5, 60 − words.length)` mots à la fin (avec leurs `defs`, tableau `defs` complété par `''` si besoin) ; 0 possible → `ValidationError('Plus de mots disponibles')`. Puis `touchGame` + diffusion. L'historique des jugements n'est jamais modifié.
  Remote : bouton « ➕ Ajouter 5 mots » visible pour un duel liste ouvert sans gagnant (même sans égalité), désactivé pendant l'envoi, à côté du panneau de jugement.

- [ ] **Step 1: Write the failing tests** (mémoire `MemoryStore`, référence injectée) :
  - `duelAddWords ajoute 5 mots plus difficiles à la fin` : liste de 3 mots, 2 jugés → contenu à 8 mots, les 3 premiers inchangés, `duels[key]` inchangé.
  - `liste épuisée : le duel repart` : 3 mots tous jugés, égalité → après ajout, snapshot hôte `duel.upcoming.length === 5` et le duel n'est plus `exhausted`.
  - `plafond à 60` : 58 mots → 60 ; à 60 → `ValidationError`.
  - `expected périmé` : `expected` ≠ longueur de l'historique → contenu inchangé.
  - `refusé hors duel orthographe` (visages) → contenu inchangé.
- [ ] **Step 2:** `npx vitest run tests/server/game-service.test.ts` → FAIL.
- [ ] **Step 3:** Implémenter (store, commande, schéma de route, bouton).
- [ ] **Step 4:** Relancer toute la suite `npx vitest run` → PASS ; `tsc` et `eslint` propres.
- [ ] **Step 5:** Laisser non commité.
