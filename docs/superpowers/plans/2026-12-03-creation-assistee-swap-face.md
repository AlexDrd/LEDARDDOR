# Création assistée du Swap Face : plan d'implémentation

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal :** dans l'atelier, créer un Swap Face sur une seule page, dans cet ordre :
- les deux noms ;
- les photos, proposées par Wikimedia ou collées / glissées / importées par lien ;
- le cadrage carré ;
- l'étape Remaker guidée ;
- la vérification et l'enregistrement.

**Architecture :**
- **Deux routes serveur réservées à l'animateur :**
  - recherche Wikimedia ;
  - récupération d'une image distante, avec garde-fou anti-SSRF.
- **Des fonctions pures testées** : noms, transformation des réponses Wikimedia, URL et IP, type d'image par les octets, calcul du cadrage.
- **Des composants client** qui ramènent toutes les sources d'image à un `Blob`, puis :
  1. cadrage en canvas (photos d'origine seulement) ;
  2. `resizeImage` ;
  3. envoi par la route existante `POST /api/host/media`.

**Tech Stack :** Next.js 16.5 (App Router), React 19, Tailwind 4, TypeScript strict, zod 4, Vitest 5. Aucune nouvelle dépendance.

**Spec :** `docs/superpowers/specs/2026-12-03-creation-assistee-swap-face-design.md`

## Global Constraints

**Projet et Next.js**
- Next.js 16 diffère de ce que tu connais. Avant d'écrire une route, lis le guide des route handlers dans `node_modules/next/dist/docs/app/`, et prends modèle sur `src/app/api/host/media/route.ts` et `src/app/api/cron/keepalive/route.ts`. Pas de `export const dynamic` (cacheComponents est actif).
- Aucune nouvelle dépendance npm. Aucune nouvelle variable d'environnement.
- Tests : `tests/**/*.test.ts`, environnement Vitest `node`. On ne teste que des fonctions pures ou à dépendances injectées : pas de DOM, pas de test de composant.

**Routes et sécurité**
- Toute nouvelle route commence par `await requireHost()` (`@/server/auth`). Les erreurs passent par `handleError` / `json` (`@/server/http`). Une route non connectée répond 401.
- Le texte visible est en français. Les messages d'erreur renvoyés au client sont en français et sans détail interne.

**Images**
- Stockage : uniquement via `POST /api/host/media`, champ FormData `file`. Limite `MAX_UPLOAD_BYTES` = 4 Mio (`@/server/media`). Types acceptés : JPEG, PNG, WebP, GIF.
- **Cadrage :** sortie **carrée**, car la télé affiche les photos en carré (`h-[..vh] w-[..vh] object-cover` dans `ScreenView.tsx`). Côté de sortie : `min(1024, côté source cadré)`, sans agrandir. Format JPEG, qualité 0.85.
- **Résultat de Remaker :** il n'est pas recadré, seulement passé par `resizeImage`.

**Wikimedia**
- `User-Agent` exact : `party-quiz-image-picker/1.0`. Jamais de nom, d'e-mail ni de nom de projet de l'animateur dans les requêtes externes.
- Les vignettes Wikimedia utilisent des largeurs standard : 960 px pour la version moyenne, 330 px pour la vignette.

**Récupération d'une image distante**
- Délai de 8 s. Au plus 3 redirections. Corps limité à 4 Mio. Seuls `http:` et `https:` sont acceptés.
- Le type d'image vient des premiers octets, jamais de l'en-tête.

**Liens externes**
- Remaker : `https://remaker.ai/face-swap-free/`.
- Google Images : `https://www.google.com/search?tbm=isch&q=<nom encodé>`.
- Les deux s'ouvrent dans un nouvel onglet, avec `rel="noopener noreferrer"`.

**Message de repli exact** quand une image distante ne peut pas être récupérée : `Impossible de récupérer cette image. Copie l'image (clic droit, Copier l'image) puis colle-la ici.`

## Review Focus

1. **Un nom d'un seul mot** (« Zidane ») ou avec des espaces en trop : le prénom vaut « Zidane », le nom reste vide, rien ne plante. La validation existante demande ensuite le nom. Test en Task 3.
2. **Une personne sans article Wikipédia, ou une recherche sans résultat** : on obtient une liste vide (ou seulement Commons), sans erreur. L'écran affiche le lien Google Images. Test en Task 1.
3. **Un lien collé qui pointe vers une page HTML** (lien de la page de résultats Google, et non de l'image) : refus avec le message de repli exact, sans stockage. Test en Task 2.
4. **Une URL qui redirige vers une adresse privée, ou un nom qui se résout en 127.0.0.1 / 10.x / 169.254.x / ::1** : refus avant toute lecture du corps. Test en Task 2.
5. **Images très larges, très hautes ou minuscules dans le cadrage** : le carré reste dans l'image, quel que soit le zoom ou le déplacement, et une petite image n'est pas agrandie. Test en Task 3.

---

### Task 1 : Recherche Wikimedia (bibliothèque + route)

**Files :**
- Create : `src/server/wikimedia.ts`
- Create : `src/app/api/host/images/search/route.ts`
- Test : `tests/server/wikimedia.test.ts`

**Interfaces :**
- Produces :
  - `export type ImageCandidate = { thumbUrl: string; url: string; title: string; width: number; height: number }`. `url` est la version moyenne (960 px ou l'original s'il est plus petit), `width`/`height` sont ses dimensions.
  - `export const WIKIMEDIA_USER_AGENT = 'party-quiz-image-picker/1.0'`
  - `export function parsePageImage(json: unknown): string | null` : lit le nom de fichier (sans préfixe `Fichier:`/`File:`) de la photo principale d'une page fr.wikipedia.
  - `export function parseCommonsImages(json: unknown): ImageCandidate[]`
  - `export async function searchWikimedia(q: string, fetchFn: typeof fetch = fetch): Promise<ImageCandidate[]>`
  - `GET /api/host/images/search?q=` répond `200 { results: ImageCandidate[] }`, ou `400 { error }` si `q` vide ou > 100 caractères après trim, ou `502 { error: 'Recherche Wikimedia indisponible. Colle une image à la place.' }` si Wikimedia échoue.

**Requêtes Wikimedia** (toutes avec `format=json&formatversion=2`, l'en-tête `User-Agent`, et `AbortSignal.timeout(8000)`) :
1. **Photo principale :** `https://fr.wikipedia.org/w/api.php?action=query&titles=<q>&redirects=1&prop=pageimages&piprop=name`. La réponse donne `query.pages[0].pageimage`. Une page manquante a `missing: true`, et pas de `pageimage`.
2. **Infos de cette photo**, si elle existe : `https://commons.wikimedia.org/w/api.php?action=query&titles=File:<nom>&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=960`.
3. **Recherche Commons :** `https://commons.wikimedia.org/w/api.php?action=query&generator=search&gsrsearch=<q> filetype:bitmap&gsrnamespace=6&gsrlimit=40&prop=imageinfo&iiprop=url|size|mime&iiurlwidth=960`.

**Résultat :** la photo principale d'abord, puis Commons, sans doublon sur `url`.

**Lecture d'une page dans `parseCommonsImages`** (`query.pages[]`) :
- **Type :** on garde seulement `imageinfo[0].mime` ∈ {`image/jpeg`, `image/png`, `image/webp`}.
- **Ordre :** tri par `page.index` croissant ; une page sans `index` va en dernier.
- **Champs retournés :**
  - `url` = `thumburl ?? url` ;
  - `width`/`height` = `thumbwidth`/`thumbheight`, à défaut `width`/`height` ;
  - `thumbUrl` = `url` dont le segment `/960px-` est remplacé par `/330px-`, ou `url` telle quelle si le segment est absent ;
  - `title` = titre sans le préfixe `File:` ni l'extension.
- **Entrée malformée :** une entrée non objet, sans `imageinfo` ou sans URL est ignorée.

- [ ] **Step 1 : écrire les tests qui échouent** dans `tests/server/wikimedia.test.ts`
  - `parsePageImage` :
    - `{query:{pages:[{title:'Mimie Mathy',pageimage:'Mimie_Mathy_2015.jpg'}]}}` donne `'Mimie_Mathy_2015.jpg'` ;
    - `{query:{pages:[{title:'Xyz',missing:true}]}}` donne `null` ;
    - `{}` donne `null` ;
    - `null` donne `null`.
  - `parseCommonsImages` :
    - deux pages JPEG avec `index` 2 et 1 sont rendues dans l'ordre 1 puis 2 ;
    - une page `image/svg+xml` et une `image/tiff` sont exclues ;
    - un `thumburl` `https://upload.wikimedia.org/.../thumb/a/ab/X.jpg/960px-X.jpg` donne un `thumbUrl` qui finit par `/330px-X.jpg` ;
    - le titre `File:Teddy Riner 2012.jpg` donne `'Teddy Riner 2012'` ;
    - une page sans `imageinfo` est ignorée ;
    - `{}` donne `[]`.
  - `searchWikimedia('Mimie Mathy', fakeFetch)` :
    - `fakeFetch` répond selon l'hôte et le paramètre `titles`/`generator` de l'URL ;
    - la photo principale est en position 0, et les résultats Commons suivent sans répéter son URL ;
    - chaque appel porte l'en-tête `User-Agent: party-quiz-image-picker/1.0`.
  - Sans article (`missing: true`) : seuls les résultats Commons reviennent, et la requête d'infos (2) n'est pas faite.
  - Si `fakeFetch` répond `ok:false` : `searchWikimedia` rejette.

- [ ] **Step 2 : lancer** `npx vitest run tests/server/wikimedia.test.ts`. Attendu : ÉCHEC (module introuvable).
- [ ] **Step 3 : implémenter** `src/server/wikimedia.ts` selon les Interfaces et les règles ci-dessus. Construire les URL avec `URLSearchParams`.
- [ ] **Step 4 : implémenter** `GET` dans `src/app/api/host/images/search/route.ts`, dans cet ordre :
  1. `requireHost()` ;
  2. lire `new URL(req.url).searchParams.get('q')`, faire un trim et contrôler la longueur ;
  3. appeler `searchWikimedia` ;
  4. si Wikimedia échoue (`catch`, en dehors de `HostOnlyError`), renvoyer 502 avec le message exact, et utiliser `handleError` pour le reste.
- [ ] **Step 5 : lancer** `npx vitest run tests/server/wikimedia.test.ts`. Attendu : SUCCÈS. Puis `npx tsc --noEmit`. Attendu : aucune erreur.
- [ ] **Step 6 : commit** : `git add src/server/wikimedia.ts src/app/api/host/images/search/route.ts tests/server/wikimedia.test.ts && git commit -m "feat(atelier): recherche de photos Wikimedia"`

### Task 2 : Récupération d'une image distante (bibliothèque + route)

**Files :**
- Create : `src/server/remote-image.ts`
- Create : `src/app/api/host/images/fetch/route.ts`
- Test : `tests/server/remote-image.test.ts`

**Interfaces :**
- Consumes : `MAX_UPLOAD_BYTES` de `@/server/media`.
- Produces :
  - `export const REMOTE_IMAGE_FALLBACK = "Impossible de récupérer cette image. Copie l'image (clic droit, Copier l'image) puis colle-la ici."`
  - `export type SniffedType = 'image/jpeg' | 'image/png' | 'image/webp' | 'image/gif'`
  - `export function sniffImageType(bytes: Uint8Array): SniffedType | null` : JPEG commence par `FF D8 FF` ; PNG par `89 50 4E 47 0D 0A 1A 0A` ; WebP par `RIFF` (octets 0-3) avec `WEBP` aux octets 8-11 ; GIF par `GIF87a` ou `GIF89a`.
  - `export function isPrivateAddress(ip: string): boolean`. Renvoie vrai pour :
    - IPv4 : `0.0.0.0/8`, `10/8`, `100.64/10`, `127/8`, `169.254/16`, `172.16/12`, `192.168/16`, `224/4` et au-delà (multicast, réservé, 255.255.255.255) ;
    - IPv6 : `::`, `::1`, `fc00::/7`, `fe80::/10`, et `::ffff:a.b.c.d` (on teste l'IPv4 incluse) ;
    - toute chaîne qui n'est pas une IP valide (par prudence).
  - `export function checkRemoteUrl(raw: string): { ok: true; url: URL } | { ok: false }`. Refus si :
    - l'URL est invalide ;
    - le schéma n'est ni `http:` ni `https:` ;
    - elle contient un identifiant ou un mot de passe ;
    - l'hôte vaut `localhost`, ou finit par `.localhost`, `.local` ou `.internal` ;
    - l'hôte est une IP littérale privée (crochets IPv6 retirés).
  - `export type RemoteImageDeps = { fetch: typeof fetch; lookup: (host: string) => Promise<string[]> }`. Le `lookup` par défaut est `dns.promises.lookup(host, { all: true })`, ramené à la liste des adresses.
  - `export async function fetchRemoteImage(raw: string, deps?: RemoteImageDeps): Promise<{ ok: true; bytes: Uint8Array; type: SniffedType } | { ok: false; error: string }>`. En cas d'échec, `error` vaut toujours `REMOTE_IMAGE_FALLBACK`, sauf pour une image trop lourde : `Image trop lourde (4 Mo maximum). Copie l'image puis colle-la ici.`
  - `POST /api/host/images/fetch`, corps JSON `{ url: string }` validé par zod, URL de 2000 caractères maximum :
    - succès : `200`, corps = les octets, en-têtes `Content-Type: <type détecté>` et `Cache-Control: no-store` ;
    - échec : `422 { error }`.

**Algorithme de `fetchRemoteImage`**, de 1 à 3 redirections au plus. Pour chaque saut :
1. `checkRemoteUrl` ;
2. si l'hôte n'est pas une IP littérale, `lookup(host)`. Refus si la liste est vide ou si **une seule** adresse est privée ;
3. `fetch(url, { redirect: 'manual', signal: AbortSignal.timeout(8000), headers: { 'User-Agent': WIKIMEDIA_USER_AGENT, Accept: 'image/*' } })` ;
4. si le statut est 301, 302, 303, 307 ou 308 avec un `Location`, résoudre `Location` par rapport à l'URL courante et recommencer ;
5. tout autre statut non 2xx est un échec ;
6. si `Content-Length` > 4 Mio, refus « trop lourde » sans lire le corps ;
7. sinon, lire le flux par morceaux et s'arrêter dès que le total dépasse 4 Mio (refus « trop lourde ») ;
8. `sniffImageType` sur les octets ; `null` est un échec.

Toute exception (délai dépassé, DNS) devient un échec.

> Limite acceptée : un DNS qui changerait de réponse entre la vérification et la connexion n'est pas couvert. La route est réservée à l'animateur, et c'est noté comme risque résiduel.

- [ ] **Step 1 : écrire les tests qui échouent** dans `tests/server/remote-image.test.ts`
  - `sniffImageType` :
    - reconnaît un en-tête JPEG, PNG, WebP (`RIFF....WEBP`), GIF89a et GIF87a ;
    - renvoie `null` pour `<!DOCTYPE html>`, pour `RIFF....WAVE` et pour un tableau vide.
  - `isPrivateAddress` est vrai pour :
    - `127.0.0.1`, `10.1.2.3`, `172.16.0.1`, `172.31.255.255`, `192.168.1.67`, `169.254.169.254`, `100.64.0.1`, `0.0.0.0` ;
    - `::1`, `fe80::1`, `fd00::1`, `::ffff:127.0.0.1`, `pas-une-ip`.
  - `isPrivateAddress` est faux pour `8.8.8.8`, `172.32.0.1`, `2a00:1450:4007::1` et `::ffff:8.8.8.8`.
  - `checkRemoteUrl` :
    - accepte `https://upload.wikimedia.org/a.jpg` ;
    - refuse `ftp://x/a.jpg`, `file:///etc/passwd`, `http://localhost/a.jpg`, `http://127.0.0.1/a.jpg`, `http://[::1]/a.jpg`, `http://user:pw@example.com/a.jpg`, `http://printer.local/a.jpg` et `pas une url`.
  - `fetchRemoteImage` avec des `deps` simulées, `lookup` renvoyant `['93.184.216.34']` par défaut :
    - **succès :** une réponse 200 dont le corps commence par `FF D8 FF` donne `{ok:true,type:'image/jpeg'}` ;
    - **page HTML :** un corps HTML avec `Content-Type: image/jpeg` donne `{ok:false,error:REMOTE_IMAGE_FALLBACK}` (le type vient des octets) ;
    - **nom résolu en privé :** si `lookup` renvoie `['127.0.0.1']`, c'est un échec et `fetch` n'est jamais appelé ;
    - **redirection vers une adresse privée :** un 302 `Location: http://169.254.169.254/latest` est un échec, avec un seul appel à `fetch` ;
    - **redirection relative :** un 302 `Location: /img.png` vers un PNG réussit, et le 2e `fetch` vise la même origine ;
    - **trop de redirections :** 4 redirections de suite donnent un échec ;
    - **trop lourd, annoncé :** `Content-Length: 5000000` donne une erreur contenant `4 Mo` ;
    - **trop lourd, sans en-tête :** un flux de 4 Mio + 1 octet sans `Content-Length` donne aussi une erreur contenant `4 Mo` ;
    - **erreur réseau :** si `fetch` rejette, c'est un échec avec `REMOTE_IMAGE_FALLBACK`.
- [ ] **Step 2 : lancer** `npx vitest run tests/server/remote-image.test.ts`. Attendu : ÉCHEC (module introuvable).
- [ ] **Step 3 : implémenter** `src/server/remote-image.ts`. `isIP` de `node:net` sert à reconnaître une IP littérale, et `WIKIMEDIA_USER_AGENT` est importé de `@/server/wikimedia`.
- [ ] **Step 4 : implémenter** `POST` dans `src/app/api/host/images/fetch/route.ts` : `requireHost()`, puis `readJson` + zod `{ url: z.string().min(1).max(2000) }`, puis `fetchRemoteImage`. Renvoyer `new Response(bytes, { headers })`, ou `json({ error }, 422)` en cas d'échec.
- [ ] **Step 5 : lancer** `npx vitest run tests/server/remote-image.test.ts`. Attendu : SUCCÈS. Puis `npx tsc --noEmit`. Attendu : aucune erreur.
- [ ] **Step 6 : commit** : `git add src/server/remote-image.ts src/app/api/host/images/fetch/route.ts tests/server/remote-image.test.ts && git commit -m "feat(atelier): récupération sûre d'une image distante"`

### Task 3 : Outils client (noms, cadrage, presse-papiers, envoi)

**Files :**
- Create : `src/lib/person-name.ts`
- Create : `src/client/image-tools.ts`
- Modify : `src/client/media.ts:11` (`resizeImage(file: Blob, maxSide = 1600)`, au lieu de `File`, sans changer le comportement)
- Test : `tests/lib/person-name.test.ts`, `tests/client/image-tools.test.ts`

**Interfaces :**
- Consumes :
  - `Person` de `@/formats/swap-face/definition` (`{ first: string; last: string }`) ;
  - `ImageCandidate` (Task 1), en type seulement ;
  - les routes `POST /api/host/images/fetch` (Task 2) et `POST /api/host/media`.
- Produces :
  - `src/lib/person-name.ts` : `export function splitFullName(full: string): Person`. Les espaces en trop sont réduits ; le premier mot donne le prénom et le reste le nom.
  - `src/client/image-tools.ts`, partie pure, testée :
    - `export type Crop = { zoom: number; cx: number; cy: number }` : `zoom` vaut 1 pour le plus grand carré possible, et le maximum est `MAX_ZOOM`. `cx`/`cy` est le centre du carré, en fraction de la largeur et de la hauteur de l'image.
    - `export const MAX_ZOOM = 4`
    - `export function clampCrop(w: number, h: number, crop: Crop): Crop` : ramène `zoom` dans [1, MAX_ZOOM], puis `cx`/`cy` pour que le carré reste dans l'image.
    - `export function cropRect(w: number, h: number, crop: Crop): { x: number; y: number; size: number }` : en pixels source, après `clampCrop`, avec `size = min(w, h) / zoom`.
    - `export function outputSize(size: number): number` = `Math.round(Math.min(1024, size))`
    - `export function slugFileName(fullName: string): string` : accents retirés, minuscules, tout caractère non alphanumérique remplacé par `-`, tirets réduits et retirés aux bords, puis `.jpg`. Une chaîne vide donne `photo.jpg`.
    - `export function googleImagesUrl(q: string): string`
    - `export function pickImageFile(dt: { files?: ArrayLike<File> | null; items?: ArrayLike<{ kind: string; type: string; getAsFile(): File | null }> | null } | null): File | null` : renvoie le premier fichier `image/*` de `files`, sinon de `items` (`kind === 'file'`), sinon `null`.
  - `src/client/image-tools.ts`, partie navigateur, non testée :
    - `export async function renderCrop(source: Blob, crop: Crop): Promise<Blob>` : passe par `createImageBitmap`, `cropRect` et un canvas carré de côté `outputSize`, en JPEG 0.85.
    - `export async function uploadImage(blob: Blob, name: string): Promise<string>` : appelle `resizeImage`, puis `POST /api/host/media`, et renvoie `path`. C'est la logique de `upload` dans `ImageDrop.tsx`, déplacée ici.
    - `export async function fetchViaServer(url: string): Promise<Blob>` : `POST /api/host/images/fetch`. Si la réponse n'est pas ok, lève `Error(body.error ?? REMOTE_IMAGE_FALLBACK_TEXT)`, où ce texte est la même chaîne exacte que le message de repli, recopiée côté client.
    - `export async function searchImages(q: string): Promise<ImageCandidate[]>` : `GET /api/host/images/search?q=`, lève `Error(body.error)` si la réponse n'est pas ok.
    - `export async function downloadFromMedia(path: string, fileName: string): Promise<void>` : `fetch(mediaUrl(path))`, puis le blob, puis un lien `<a download>` sur une URL objet, révoquée ensuite.

- [ ] **Step 1 : écrire les tests qui échouent**
  - `tests/lib/person-name.test.ts` :
    - `'Mimie Mathy'` donne `{first:'Mimie',last:'Mathy'}` ;
    - `'  Jean-Claude   Van Damme '` donne `{first:'Jean-Claude',last:'Van Damme'}` ;
    - `'Zidane'` donne `{first:'Zidane',last:''}` ;
    - `''` donne `{first:'',last:''}`.
  - `tests/client/image-tools.test.ts` :
    - **`cropRect` :**
      - `cropRect(2000,1000,{zoom:1,cx:0.5,cy:0.5})` donne `{x:500,y:0,size:1000}` ;
      - `cropRect(1000,2000,{zoom:2,cx:0.5,cy:0.25})` donne `{x:250,y:250,size:500}` ;
      - `cropRect(2000,1000,{zoom:1,cx:0,cy:0})` donne `{x:0,y:0,size:1000}` (ramené dans l'image) ;
      - `cropRect(2000,1000,{zoom:1,cx:1,cy:1})` donne `{x:1000,y:0,size:1000}`.
    - **`clampCrop` :** `clampCrop(800,600,{zoom:9,cx:0.5,cy:0.5}).zoom` vaut 4, et `clampCrop(800,600,{zoom:0.2,cx:0.5,cy:0.5}).zoom` vaut 1.
    - **Petite image :** `outputSize(300)` vaut 300 et `outputSize(1500)` vaut 1024.
    - **`slugFileName` :** `'Teddy Riner'` donne `'teddy-riner.jpg'` ; `'Mimie Mathy'` donne `'mimie-mathy.jpg'` ; `'Éric  Cantona!'` donne `'eric-cantona.jpg'` ; `''` donne `'photo.jpg'`.
    - **`googleImagesUrl` :** `'Mimie Mathy'` donne `'https://www.google.com/search?tbm=isch&q=Mimie%20Mathy'`.
    - **`pickImageFile` :**
      - un `files` contenant un `text/plain` puis un `image/png` renvoie le PNG ;
      - des `items` seuls avec `{kind:'file',type:'image/jpeg',getAsFile}` renvoient ce fichier ;
      - des `items` de texte seulement renvoient `null` ;
      - `null` renvoie `null`.
    - Utiliser `new File([new Uint8Array([1])], 'a.png', { type: 'image/png' })`, disponible dans Node 24.
- [ ] **Step 2 : lancer** `npx vitest run tests/lib/person-name.test.ts tests/client/image-tools.test.ts`. Attendu : ÉCHEC (modules introuvables).
- [ ] **Step 3 : implémenter** `src/lib/person-name.ts` et `src/client/image-tools.ts`, puis élargir `resizeImage` à `Blob`.
- [ ] **Step 4 : lancer** `npm test`. Attendu : tous les tests passent, anciens compris. Puis `npx tsc --noEmit`. Attendu : aucune erreur.
- [ ] **Step 5 : commit** : `git add src/lib/person-name.ts src/client/image-tools.ts src/client/media.ts tests/lib/person-name.test.ts tests/client/image-tools.test.ts && git commit -m "feat(atelier): outils client pour noms, cadrage et images"`

### Task 4 : Composants de sélection, de recherche et de cadrage

**Files :**
- Create : `src/formats/swap-face/ImageSourcePicker.tsx`
- Create : `src/formats/swap-face/PhotoSearch.tsx`
- Create : `src/formats/swap-face/CropBox.tsx`

**Interfaces :**
- Consumes (Task 3) : `pickImageFile`, `fetchViaServer`, `searchImages`, `googleImagesUrl`, `Crop`, `clampCrop`, `MAX_ZOOM`, `renderCrop`. `ImageCandidate` (Task 1), en type seulement.
- Produces :
  - **`ImageSourcePicker({ label, onPick, busy? }: { label: string; onPick: (blob: Blob) => void; busy?: boolean })`** : une zone focusable (`tabIndex={0}`) qui accepte :
    - le **collage** : `onPaste` avec `pickImageFile(e.clipboardData)`. Si le presse-papiers contient seulement du texte qui commence par `http`, il est traité comme un lien ;
    - le **glisser-déposer** : `pickImageFile(e.dataTransfer)` ;
    - les boutons **Choisir** (fichier) et **Appareil photo** (`capture="environment"`) ;
    - un champ **« Coller un lien d'image »** avec le bouton **Importer**, qui appelle `fetchViaServer`.

    Texte d'aide : « Clique ici puis Ctrl+V, glisse une image, ou importe un lien ». Si le contenu n'est pas une image, afficher « Ce n'est pas une image. » Les erreurs de `fetchViaServer` sont affichées telles quelles (`role="alert"`).
  - **`PhotoSearch({ initialQuery, onPick }: { initialQuery: string; onPick: (blob: Blob) => void })`** :
    - un champ de requête, pré-rempli et resynchronisé quand `initialQuery` change tant que l'utilisateur ne l'a pas modifié ;
    - le bouton **Chercher**, qui appelle `searchImages` ;
    - une grille des résultats 8 par 8, avec **Plus de résultats** tant qu'il en reste. Aucun nouvel appel réseau, on avance dans la liste déjà reçue ;
    - un clic sur une vignette appelle `fetchViaServer(c.url)` puis `onPick` ;
    - le lien **« Chercher sur Google Images ↗ »** (`googleImagesUrl(query)`, nouvel onglet), toujours visible ;
    - si la liste est vide : « Aucune photo trouvée sur Wikimedia. Cherche sur Google Images puis colle l'image ci-dessous. »
  - **`CropBox({ source, onDone, onCancel }: { source: Blob; onDone: (cropped: Blob) => void; onCancel: () => void })`** :
    - un cadre carré qui affiche l'image (URL objet, révoquée au démontage) ;
    - le déplacement se fait au pointeur (pointer events), en n'animant que `transform` ;
    - un curseur de zoom de 1 à `MAX_ZOOM` ;
    - l'état est un `Crop` qui passe toujours par `clampCrop` ;
    - **Valider** appelle `renderCrop(source, crop)` puis `onDone`, et **Annuler** appelle `onCancel`.

- [ ] **Step 1 : implémenter les trois composants** selon les Interfaces. Reprendre les classes de `@/components/AtelierShell` (`btn`, `field`) et le style des zones de `ImageDrop.tsx`.
- [ ] **Step 2 : lancer** `npx tsc --noEmit && npm run lint`. Attendu : aucune erreur.
- [ ] **Step 3 : commit** : `git add src/formats/swap-face/ImageSourcePicker.tsx src/formats/swap-face/PhotoSearch.tsx src/formats/swap-face/CropBox.tsx && git commit -m "feat(atelier): sélection, recherche et cadrage des photos"`

### Task 5 : Nouveau formulaire Swap Face (5 étapes) et Remaker guidé

**Files :**
- Create : `src/formats/swap-face/PersonStep.tsx`
- Create : `src/formats/swap-face/RemakerStep.tsx`
- Modify : `src/formats/swap-face/EditorForm.tsx` (mise en page en étapes ; état, validation, `frenchErrors`, gel des noms inversés, note, points, `Preview` et `saveQuestion` inchangés)
- Delete : `src/formats/swap-face/ImageDrop.tsx`, remplacé par les composants de la Task 4
- Modify : `README.md`, une courte section « Créer un Swap Face »

**Interfaces :**
- Consumes :
  - `splitFullName` ;
  - `slugFileName`, `uploadImage`, `downloadFromMedia`, `resizeImage` ;
  - `ImageSourcePicker`, `PhotoSearch`, `CropBox` ;
  - `mediaUrl`.
- Produces :
  - **`PersonStep({ label, person, onPerson, photo, onPhoto })`** : `photo` est le chemin de stockage, ou `''`.
    - Un champ **« Nom complet »** : sa saisie appelle `onPerson(splitFullName(v))`. Il est initialisé à `first + ' ' + last` (trim).
    - Sous le champ, les entrées **Prénom** et **Nom**, modifiables séparément.
    - Si `photo` existe : la photo et un bouton **Changer la photo**.
    - Sinon : `PhotoSearch` (`initialQuery` = nom complet) et `ImageSourcePicker`.
    - Une photo choisie passe par `CropBox`, puis par `uploadImage(cropped, slugFileName(nom))`, puis `onPhoto(path)`.
  - **`RemakerStep({ a, b, origA, origB, swap1, swap2, onSwap1, onSwap2 })`** : deux blocs.
    - **Bloc 1** (obligatoire) : « Visage de {A} sur le corps de {B} ».
      - Consigne : « Dans Remaker : *Original Image* = photo de {B}, *Target face* = photo de {A} ».
      - Bouton **Télécharger la photo de {B}** : `downloadFromMedia(origB, slugFileName(B))`.
      - Bouton **Télécharger la photo de {A}** : même chose avec A.
      - Lien **Ouvrir Remaker ↗**.
      - Zone de résultat `ImageSourcePicker` : `resizeImage` via `uploadImage`, **sans** cadrage, puis `onSwap1(path)`.
      - Aperçu, avec un bouton **Retirer**.
    - **Bloc 2** (facultatif) : même chose dans l'autre sens, vers `swap2`.
    - Les boutons de téléchargement sont désactivés tant que les deux photos d'origine ne sont pas enregistrées, avec le message « Choisis d'abord les deux photos ».
  - **`EditorForm`**, même signature qu'avant. Sections numérotées :
    1. Les deux personnes (deux `PersonStep` côte à côte sur `sm:`) ;
    2. et 3. (dans `PersonStep`) : photos et cadrage ;
    4. Le Swap Face dans Remaker (`RemakerStep`) ;
    5. Vérifier et enregistrer : noms inversés (gel inchangé), note, points, `Preview`, erreurs, bouton.

    Les états `orig1`/`orig2` et `swap1`/`swap2` gardent leur sens actuel. En édition, tout est pré-rempli depuis `initial`.

- [ ] **Step 1 : implémenter** `PersonStep.tsx` et `RemakerStep.tsx`, réécrire la mise en page d'`EditorForm.tsx`, supprimer `ImageDrop.tsx` et vérifier qu'aucun import ne s'y réfère (`grep -r ImageDrop src` ne renvoie rien).
- [ ] **Step 2 : README.** Ajouter une section « Créer un Swap Face (création assistée) » de 5 à 8 lignes : le parcours, les photos Wikimedia sans clé, le collage depuis Google Images, Remaker (*Original Image* = le corps, *Target face* = le visage).
- [ ] **Step 3 : lancer** `npm test && npx tsc --noEmit && npm run lint && npm run build`. Attendu : tout passe, et le build liste les routes `/api/host/images/search` et `/api/host/images/fetch`.
- [ ] **Step 4 : vérification manuelle** avec `npm run dev` et l'animateur connecté (`npm run dev:host` si besoin) :
  1. sur `/atelier`, ouvrir un thème et créer une question Swap Face ;
  2. taper « Mimie Mathy » : le prénom et le nom se remplissent ;
  3. Chercher : des vignettes s'affichent ;
  4. en choisir une, la cadrer et valider : la photo enregistrée s'affiche ;
  5. pour la 2e personne, coller une image avec Ctrl+V depuis un autre onglet ;
  6. télécharger les deux photos : les noms des fichiers sont parlants ;
  7. déposer une image quelconque comme résultat ;
  8. enregistrer : la question apparaît dans le thème ;
  9. la rouvrir : tout est pré-rempli.

  Noter dans le rapport chaque point qui n'a pas pu être vérifié.
- [ ] **Step 5 : commit** : `git add -A src/formats/swap-face README.md && git commit -m "feat(atelier): création assistée du Swap Face en 5 étapes"`
