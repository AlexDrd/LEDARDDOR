# Swap Face : recherche de personnes tolérante et prénom/nom automatiques

Statut : 4 décembre 2026, validé par l'animateur (« ok go », puis « je te laisse faire, fais le max et on corrigera ensuite »).

## 1. Intention

L'animateur a testé la création assistée du Swap Face. Il a tapé « Fabien Barthes » au lieu de « Barthez » : rien n'a été trouvé, et il a dû corriger lui-même le prénom et le nom. Ses mots : « sinon je n'ai aucune plus-value à passer par l'application, je dois tout faire moi-même en ligne ». Il veut :
- un seul champ par personne ;
- des propositions même quand le nom est mal orthographié ;
- un prénom et un nom détectés automatiquement.

## 2. Objectifs, non-objectifs

- **Objectifs** :
  - un champ unique « Personne A » qui propose des personnes pendant la frappe, avec correction orthographique ;
  - le prénom et le nom tirés de Wikidata ;
  - la recherche de photos lancée toute seule ;
  - la photo principale de l'article ouverte d'office dans le cadrage.
- **Non-objectifs** : le Swap Face généré automatiquement (payant, à décider plus tard), Google Images.
- **Anti-objectif** : bloquer une personne absente de Wikipédia (un ami, par exemple). Le texte tapé doit toujours rester utilisable.

## 3. Approches

- **Recherche Wikipédia FR, avec suggestion de correction, puis Wikidata pour les noms** (retenue). Elle tolère les fautes : `srinfo=suggestion` transforme « fabien barthes » en « fabien barthez ». Elle donne aussi une description courte pour distinguer les homonymes, une vignette et l'identifiant Wikidata.
- **Wikidata seul** : sa recherche ne fait que des préfixes, sans tolérance aux fautes. Écartée.
- **Google** : clé et compte nécessaires. Écartée par l'animateur.

## 4. Fonctionnement

1. **Saisie** : l'animateur tape dans « Personne A ». Après 400 ms sans frappe, et à partir de 2 caractères, l'appli interroge `GET /api/host/people/search?q=`, une route réservée à l'animateur.
2. **Côté serveur** :
   - la recherche porte sur fr.wikipedia : `generator=search`, 8 résultats, avec `prop=pageimages|description|pageprops` ;
   - si Wikipédia renvoie une suggestion de correction, on cherche aussi la suggestion, et ses résultats passent en premier, sans doublon ;
   - pour chaque résultat qui a un identifiant Wikidata, on lit le prénom (P735) et le nom de famille (P734) en libellé français, ou anglais à défaut ;
   - chacun prend la valeur de rang « preferred » si elle existe, sinon la première ;
   - à défaut, on découpe le titre de l'article sans sa parenthèse d'homonymie (« Fabien Barthez (footballeur) » donne « Fabien Barthez ») : le premier mot est le prénom, le reste le nom.
3. **Réponse** : une liste de candidats `{ title, description, thumbUrl, image, firstName, lastName }`.
   - `image` est le nom du fichier de la photo principale.
   - `title` est le titre sans parenthèse.
4. **Côté navigateur** :
   - une liste déroulante montre une vignette, le titre et la description ;
   - le clavier fonctionne : flèches, Entrée et Échap.
5. **Clic sur une personne** :
   - le champ prend le titre, et `first`/`last` prennent les valeurs de Wikidata ;
   - la recherche de photos se lance sur ce titre ;
   - si la personne a une photo principale, elle est récupérée par le serveur et ouverte dans le cadrage. L'animateur peut annuler et en choisir une autre.
6. **Sans clic sur une personne** : le texte tapé est découpé comme aujourd'hui (`splitFullName`).
7. **Prénom et nom modifiables** : ils restent visibles en petit (« Prénom : Fabien · Nom : Barthez ») avec un lien « Modifier ». Le lien ouvre les deux champs actuels.
8. **Champ de recherche de photos** : le champ séparé de requête disparaît de l'écran par défaut. Le lien Google Images et le collage restent. Un petit lien « Chercher une autre photo » rouvre la requête modifiable.
9. **En cas d'erreur réseau** : un message en français s'affiche, et le texte tapé reste utilisable.

## 5. Contraintes

- Gratuit, sans clé, sans nouvelle dépendance, sans variable d'environnement.
- `User-Agent` générique, `WIKIMEDIA_USER_AGENT` existant.
- Route réservée à l'animateur : `await connection()`, puis `requireHost`.
- Requête de 2 à 100 caractères.
- Fonctions pures testées pour la lecture des réponses Wikipédia et Wikidata, et pour la fusion avec la suggestion.
- Texte visible en français.
- L'édition d'une question existante reste pré-remplie : le champ affiche « prénom nom ».

## 6. Laissé au constructeur

La mise en page exacte de la liste déroulante, et le découpage en composants.
