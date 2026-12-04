# Recherche de personnes (Swap Face) : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** un seul champ par personne dans le Swap Face. Il propose des personnes malgré les fautes, remplit le prénom et le nom depuis Wikidata, et ouvre la photo principale dans le cadrage.

**Architecture :**
- **Serveur :** une fonction `searchPeople` dans `src/server/people.ts` (Wikipédia FR, puis Wikidata), exposée par une route réservée à l'animateur.
- **Navigateur :** un composant `PersonPicker`, une liste déroulante qui remplace les champs « Nom complet », « Prénom » et « Nom » de `PersonStep`. `PhotoSearch` est piloté par la personne choisie.

**Tech Stack :** Next.js 16.5, React 19, TypeScript strict, Vitest 5. Aucune dépendance nouvelle.

**Spec :** `docs/superpowers/specs/2026-12-04-recherche-personnes-design.md`

## Global Constraints

- **Next.js 16 :** lire `node_modules/next/dist/docs/` avant d'écrire la route. Un handler GET fait `await connection()`, puis `requireHost()`. Pas de `export const dynamic`.
- **Dépendances :** aucune nouvelle dépendance ni variable d'environnement. Garder le `User-Agent` `WIKIMEDIA_USER_AGENT` et la fonction `getJson` de `src/server/wikimedia.ts`, à exporter ou à partager.
- **Tests :** `tests/**/*.test.ts`, environnement `node`. Les fonctions pures de lecture sont testées avec des réponses JSON d'exemple, sans réseau.
- **Texte :** tout le texte visible est en français.
- **Requête :** de 2 à 100 caractères après `trim`. Sinon, la route renvoie 400 avec « Recherche invalide (2 à 100 caractères). ». Une erreur réseau renvoie 502 avec « Recherche Wikipédia indisponible. Tape le nom à la main. ».

## Review Focus

1. **Nom mal orthographié** (« fabien barthes ») : Fabien Barthez apparaît en premier (test de fusion avec la suggestion en Task 1).
2. **Personne sans Wikidata ou sans P735/P734** : repli sur le titre sans parenthèse, découpé (test en Task 1).
3. **Personne absente de Wikipédia** : le texte tapé reste utilisable, et le prénom/nom viennent de `splitFullName` (Task 2, revue).
4. **Réponses dans le désordre** (frappe rapide) : une réponse périmée n'écrase jamais une plus récente (Task 2, garde par jeton).
5. **Édition d'une question existante** : le champ est pré-rempli avec « prénom nom », et rien ne déclenche une recherche ou un cadrage tout seul à l'ouverture (Task 2, revue).

---

### Task 1 : Recherche serveur de personnes

**Files :**
- Create : `src/server/people.ts`
- Create : `src/app/api/host/people/search/route.ts`
- Modify : `src/server/wikimedia.ts` (exporter `getJson`), si besoin
- Test : `tests/server/people.test.ts`

**Interfaces (Produces) :**
- `export type PersonCandidate = { title: string; description: string; thumbUrl: string | null; image: string | null; firstName: string; lastName: string }`
- `export function stripDisambiguation(title: string): string` : `'Fabien Barthez (footballeur)'` → `'Fabien Barthez'`.
- `export function parseWikiSearch(json: unknown): { pages: { title: string; description: string; thumbUrl: string | null; image: string | null; qid: string | null; index: number }[]; suggestion: string | null }` : lit une réponse `action=query&generator=search&prop=pageimages|description|pageprops&ppprop=wikibase_item&piprop=thumbnail|name&pithumbsize=200&srinfo=suggestion` (formatversion 2). Les pages sont triées par `index`. La suggestion vient de `query.searchinfo.suggestion`.
- `export function mergeResults(primary: P[], suggested: P[]): P[]` : les résultats de la suggestion passent en premier, sans doublon de titre, 8 au maximum.
- `export function pickNameIds(entity: unknown): { given: string | null; family: string | null }` : lit une entité Wikidata (`claims.P735` et `claims.P734`). Elle prend le premier claim de rang `preferred`, sinon le premier claim qui n'est pas `deprecated`, et en renvoie l'identifiant Q.
- `export function labelOf(entity: unknown): string | null` : libellé `fr`, sinon `en`.
- `export function namesFor(title: string, given: string | null, family: string | null): { firstName: string; lastName: string }`. Si les deux libellés existent, elle les utilise. S'il n'en existe qu'un, elle complète avec le reste du titre. Sinon, `splitFullName(stripDisambiguation(title))`.
- `export async function searchPeople(q: string, fetchFn?: typeof fetch): Promise<PersonCandidate[]>` :
  1. recherche Wikipédia ;
  2. si une suggestion existe et qu'elle diffère de `q` sans tenir compte de la casse, seconde recherche sur la suggestion, puis fusion ;
  3. un appel `wbgetentities&ids=Q1|Q2…&props=claims` sur les QID ;
  4. un appel `wbgetentities&ids=…&props=labels&languages=fr|en` sur les identifiants de prénom et de nom ;
  5. calcul de `namesFor`.

  Si les appels Wikidata échouent, elle se replie sur `namesFor(title, null, null)` sans échouer.

- [ ] **Step 1 : écrire les tests qui échouent** avec des JSON d'exemple :
  - `parseWikiSearch` lit 2 pages, dans l'ordre de `index`, avec la suggestion `'fabien barthez'` ;
  - `mergeResults` met Barthez en premier, ne garde pas de doublon et coupe à 8 ;
  - `pickNameIds` préfère le rang `preferred` et ignore `deprecated` ;
  - `labelOf` : `fr`, sinon `en`, sinon `null` ;
  - `namesFor` couvre les cas Zidane complet, `given` seul et rien ;
  - `stripDisambiguation` ;
  - `searchPeople` avec un `fetchFn` simulé qui répond selon l'URL : faute → suggestion → Wikidata, résultat `{ title: 'Fabien Barthez', firstName: 'Fabien', lastName: 'Barthez' }` en premier ; une panne Wikidata donne le repli par le titre.
- [ ] **Step 2 : lancer** `npx vitest run tests/server/people.test.ts`. Attendu : ÉCHEC.
- [ ] **Step 3 : implémenter** `people.ts`, puis la route GET (même modèle que `src/app/api/host/images/search/route.ts`), qui renvoie `{ results }`.
- [ ] **Step 4 : lancer** `npx tsc --noEmit && npm run lint && npm test`. Attendu : tout passe.
- [ ] **Step 5 : commit** : `feat(swap-face): recherche de personnes tolérante (Wikipédia + Wikidata)`

### Task 2 : Champ unique « Personne » dans le Swap Face

**Files :**
- Create : `src/formats/swap-face/PersonPicker.tsx`
- Modify : `src/formats/swap-face/PersonStep.tsx`, `src/formats/swap-face/PhotoSearch.tsx`, `src/client/image-tools.ts` (`searchPeople(q)` côté client), `README.md` (section Swap Face assisté)

**Interfaces :**
- Consumes : la route `GET /api/host/people/search?q=` → `{ results: PersonCandidate[] }`, avec `import type` depuis `src/server/people.ts`.
- `PersonPicker({ label, value, onText, onChoose })` :
  - `value` : texte affiché ;
  - `onText(text)` : à chaque frappe ;
  - `onChoose(c: PersonCandidate)` : au choix d'une personne.
- `PhotoSearch` reçoit en plus `autoQuery?: { q: string; key: number; mainImage: string | null }`. Quand la `key` change :
  - la recherche se lance sur `q` ;
  - si `mainImage` existe, elle prend dans les résultats le candidat dont le titre de fichier correspond. Sinon, elle importe `https://commons.wikimedia.org/wiki/Special:FilePath/<mainImage>?width=960` via `fetchViaServer` et appelle `onPick` : le cadrage s'ouvre.
  - le champ de requête est replié derrière « Chercher une autre photo ».

**Comportement :**
- **Recherche :** elle part 400 ms après la dernière frappe, dès 2 caractères. Un jeton empêche une réponse périmée d'écraser une plus récente.
- **Liste déroulante :**
  - jusqu'à 8 personnes, avec vignette, titre et description ;
  - clavier : ↑ ↓ pour se déplacer, Entrée pour choisir, Échap pour fermer ;
  - un clic choisit la personne ;
  - « Recherche… » s'affiche pendant l'appel, « Aucune personne trouvée » s'il n'y a rien. Le texte tapé reste utilisable.
- **Choix d'une personne :**
  - `onPerson({ first: c.firstName, last: c.lastName })` ;
  - le champ affiche `c.title` ;
  - la recherche de photos se lance (`autoQuery`), et la photo principale s'ouvre dans le cadrage s'il n'y a pas déjà de photo.
- **Frappe libre :** `onPerson(splitFullName(text))`, comme aujourd'hui.
- **Prénom et nom :** sous le champ, « Prénom : X · Nom : Y » et un lien « Modifier », qui ouvre les deux champs actuels.
- **Édition :** le champ est pré-rempli avec « prénom nom ». Aucune recherche ni aucun cadrage ne part tout seul à l'ouverture.

- [ ] **Step 1 : implémenter.**
- [ ] **Step 2 : lancer** `npx tsc --noEmit && npm run lint && npm test && npm run build`. Attendu : tout passe.
- [ ] **Step 3 : commit** : `feat(swap-face): un seul champ par personne, suggestions et photo principale`
