# Création assistée du Swap Face (version gratuite)

Statut : brainstorm du 3 décembre 2026 ; approche A choisie par l'animateur (« go partir sur A et on test »). C'est le premier chantier de création assistée. Une fois validé à l'usage, on passera à un autre format, puis à la génération de duos ou de thèmes par Claude Code (approche B, plus tard).

## 1. Intention

Aujourd'hui, pour un Swap Face, l'animateur :
1. pense à un duo dont le mélange sera drôle, par exemple Mimie Mathy et Teddy Riner ;
2. cherche des photos où les visages se voient bien ;
3. fait le montage dans une appli gratuite de Swap Face (Remaker, `https://remaker.ai/face-swap-free/`) ;
4. monte une diapo PPT avec les animations : visage mélangé, réponses, puis photos d'origine en avant/après.

L'appli fait déjà l'étape 4. **Ce chantier accélère les étapes 2 et 3**, sans coût, en regroupant tout sur une seule page de l'atelier.

## 2. Objectifs, non-objectifs, anti-objectifs

- **Objectifs** :
  - taper deux noms et obtenir des photos **Google Images** à choisir d'un clic ;
  - pouvoir aussi coller une image (Ctrl+V), la glisser ou coller un lien d'image ;
  - cadrer le visage ;
  - être guidé pas à pas dans Remaker ;
  - déposer le résultat ;
  - avoir les noms et l'aperçu remplis tout seuls.
- **Non-objectifs** :
  - la génération automatique du Swap Face : payante, repoussée « en fonction de la qualité » ;
  - la génération de duos ou de thèmes par Claude Code (chantier suivant) ;
  - les autres formats ;
  - le nouveau style rouge et or (chantier identité visuelle, construit après).
- **Anti-objectifs** :
  - faire piloter le site gratuit de Remaker par l'appli : c'est contraire à ses conditions d'utilisation, et fragile ;
  - lire les pages Google « à la main » : interdit, et casse souvent ;
  - exposer une clé d'API au navigateur ;
  - perdre une image parce que le site d'origine l'a retirée.

## 3. Contraintes

- **L'API d'images de Google** (Custom Search JSON API) est fermée aux nouveaux clients depuis 2026 et s'arrête le 1er janvier 2027. Les vrais résultats Google Images passent donc par **SerpApi** (moteur `google_images`) :
  - offre gratuite de 250 recherches par mois, très au-delà de l'usage prévu (environ 20 par soirée) ;
  - il faut vérifier dans la documentation SerpApi que les recherches d'images comptent bien dans ce quota.
- **La clé** `SERPAPI_KEY` reste côté serveur : `.env.local`, plus une variable **Secret** sur Vercel. Sans clé, la recherche affiche « Recherche d'images indisponible » et le collage reste possible.
- **Les quiz sont privés** (décision de l'animateur) : les images de Google sont utilisées pour des soirées entre amis.
- **Le stockage reste celui d'aujourd'hui** : bucket `media`, clés opaques `<uuid>.<ext>`, 4 Mo maximum par image, JPEG, PNG, WebP ou GIF.
- **Contraintes déjà posées** : interface en français ; toutes les routes et actions réservées à l'animateur (`requireHost`) ; Next 16 (`proxy.ts`, params en Promise, cacheComponents) ; tests Vitest sous `tests/`.

## 4. Approches considérées

- **A. Tout dans l'atelier, version gratuite** (retenue) : recherche Google Images via SerpApi, collage, glisser-déposer ou lien, cadrage, étape Remaker guidée, dépôt du résultat, remplissage automatique.
- **B. A, plus des duos et photos proposés par Claude Code sous forme de pack importé** : plus puissant, prévu ensuite.
- **C. Automatiser Remaker gratuitement** : écartée, pour les conditions d'utilisation et la fragilité. Piste future, payante : l'API officielle de Remaker par crédits, de l'ordre de 2,50 $ pour 150 swaps selon des sites tiers, ou un modèle sur Replicate.

## 5. Le parcours (une seule page, de haut en bas)

1. **Les deux personnes** :
   - un champ par personne, par exemple « Mimie Mathy » ;
   - le prénom et le nom sont déduits : le premier mot est le prénom, le reste est le nom (« Jean-Claude Van Damme » donne « Jean-Claude » et « Van Damme ») ;
   - le prénom et le nom restent modifiables séparément, comme aujourd'hui.
2. **Les photos** (par personne) :
   - **Rechercher** lance une recherche Google Images sur le nom, et la requête est modifiable (par exemple ajouter « visage ») ;
   - on affiche environ 8 vignettes, avec un bouton « Plus de résultats » si SerpApi le permet simplement ;
   - un clic sur une vignette choisit la photo ;
   - autres sources pour la même étape : coller avec Ctrl+V, glisser-déposer, choisir un fichier, appareil photo, ou coller un lien d'image.
3. **Le cadrage** : après le choix, un cadre de zoom et de déplacement permet de centrer le visage.
   - Le résultat cadré, redimensionné et en JPEG est la photo d'origine enregistrée : c'est celle de l'avant/après sur la télé.
   - Le format du cadre est laissé au constructeur (portrait 4:5 suggéré), cohérent avec l'affichage de la révélation.
4. **Le Swap Face dans Remaker** (guidé) :
   - pour chaque sens, la page affiche la consigne propre à Remaker. Exemple pour « le visage de Mimie sur Teddy » : *Original Image* = photo de Teddy, *Target face* = photo de Mimie ;
   - un bouton télécharge les photos cadrées avec des noms parlants (`teddy-riner.jpg`) ;
   - un bouton ouvre Remaker dans un nouvel onglet ;
   - une zone de dépôt reçoit le résultat (collage, glisser ou fichier) ;
   - un ou deux sens, comme aujourd'hui (1 ou 2 images échangées).
5. **Vérifier et enregistrer** :
   - les noms inversés sont calculés (avec le gel existant s'ils sont modifiés à la main) ;
   - l'aperçu des 3 étapes, la note et les points restent comme aujourd'hui ;
   - l'enregistrement se fait dans le thème.

**L'édition d'une question existante** garde le même écran, pré-rempli.

## 6. Points techniques pour le constructeur

- **Un seul circuit pour toutes les sources d'image** : n'importe quelle source donne un `Blob`, puis cadrage (canvas), puis `resizeImage`, puis envoi par la route existante `POST /api/host/media`. On évite ainsi les images brutes orphelines dans le stockage.
- **Recherche** : une route réservée à l'animateur, par exemple `GET /api/host/images/search?q=` :
  - elle appelle SerpApi côté serveur et renvoie une liste réduite (vignette, URL d'origine, titre, dimensions) ;
  - la transformation de la réponse SerpApi est une fonction pure, testée ;
  - les erreurs du quota ou de la clé sont traduites en messages français.
- **Récupération d'une image distante** (vignette choisie ou lien collé) : une route réservée à l'animateur qui télécharge l'image côté serveur et la renvoie au navigateur. On contourne ainsi le CORS, qui empêcherait le cadrage en canvas. La route doit :
  - accepter seulement `http`/`https` ;
  - refuser les adresses locales ou privées (garde-fou contre le SSRF), y compris après les redirections ;
  - avoir un délai maximal et une taille maximale ;
  - vérifier le vrai type par les premiers octets (JPEG, PNG, WebP, GIF), pas seulement l'en-tête ;
  - si l'original est trop gros ou refuse le téléchargement, se rabattre sur la vignette.
- **Collage** : écouter l'événement `paste` sur la zone ou la page, récupérer `clipboardData.files` ou les éléments `image/*`.
- **Téléchargement des photos cadrées** pour Remaker : générer le fichier côté navigateur, sans aller-retour serveur.
- **Fonctions pures testées** : découpage prénom/nom, transformation SerpApi, validation d'URL (schéma, IP privées), détection du type par les octets.
- **Documentation** : README (nouvelle variable `SERPAPI_KEY`, en local et sur Vercel) et `.env.example`.

## 7. Choix faits par Claude (à corriger si besoin)

- **Une recherche compte pour une seule fois** : SerpApi renvoie environ 100 images par appel. On n'en affiche que 8 ; « Plus de résultats » fait défiler ces mêmes résultats sans nouvel appel. Le quota gratuit est de 250 recherches par mois et 50 par heure, selon la page tarifs de SerpApi.
- **La limite de Vercel** : une réponse de fonction ne peut pas dépasser 4,5 Mo. La route de récupération plafonne donc l'image distante à environ 4 Mo et se rabat sur la vignette au-delà.
- **Le résultat de Remaker n'est pas recadré** : il garde le cadrage de la photo « Original Image », qui est déjà cadrée. Il passe seulement par `resizeImage`.
- **Chaque image échangée est étiquetée selon son sens** (« Visage de Mimie sur Teddy »). Le modèle de données ne change pas (`swapImages` : 1 ou 2).
- **L'écran est pensé d'abord pour le PC**, à cause de Remaker et du Ctrl+V. Sur téléphone, il reste utilisable avec le choix de fichier et l'appareil photo.
- **En édition**, les images déjà enregistrées s'affichent et peuvent être remplacées ; le recadrage ne s'applique qu'aux nouvelles images.
- **Le cadrage ne garde pas l'image d'origine** : seul le résultat cadré est stocké, comme prévu au §6.

## 8. Laissé au constructeur

- La mise en page exacte de l'écran, le format du cadre et l'ergonomie du zoom.
- Le nombre de résultats et la pagination.
- Le découpage en composants (par exemple `PersonPicker`, `PhotoSearch`, `CropBox`, `RemakerStep`).
