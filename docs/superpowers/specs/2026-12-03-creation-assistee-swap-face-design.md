# Création assistée du Swap Face (version gratuite)

Statut : brainstorm du 3 décembre 2026 ; approche A choisie par l'animateur (« go partir sur A et on test »). Photos proposées depuis **Wikimedia** (« restons sur wikimedia et au pire je fournirai les photos »). C'est le premier chantier de création assistée. Une fois validé à l'usage, on passera à un autre format, puis à la génération de duos ou de thèmes par Claude Code (approche B, plus tard).

## 1. Intention

Aujourd'hui, pour un Swap Face, l'animateur :
1. pense à un duo dont le mélange sera drôle, par exemple Mimie Mathy et Teddy Riner ;
2. cherche des photos où les visages se voient bien ;
3. fait le montage dans une appli gratuite de Swap Face (Remaker, `https://remaker.ai/face-swap-free/`) ;
4. monte une diapo PPT avec les animations : visage mélangé, réponses, puis photos d'origine en avant/après.

L'appli fait déjà l'étape 4. **Ce chantier accélère les étapes 2 et 3**, sans coût, en regroupant tout sur une seule page de l'atelier.

## 2. Objectifs, non-objectifs, anti-objectifs

- **Objectifs** :
  - taper deux noms et obtenir des photos **Wikimedia** (Wikipédia et Wikimedia Commons) à choisir d'un clic ;
  - si Wikimedia n'a rien de bon, pouvoir coller une image (Ctrl+V depuis Google Images, par exemple), la glisser, la choisir dans un fichier ou coller un lien d'image ;
  - cadrer le visage ;
  - être guidé pas à pas dans Remaker ;
  - déposer le résultat ;
  - avoir les noms et l'aperçu remplis tout seuls.
- **Non-objectifs** :
  - la recherche automatique dans Google Images : l'API officielle ferme et les services tiers demandent un compte, que l'animateur n'a pas pu ouvrir ;
  - la génération automatique du Swap Face : payante, repoussée « en fonction de la qualité » ;
  - la génération de duos ou de thèmes par Claude Code (chantier suivant) ;
  - les autres formats ;
  - le nouveau style rouge et or (chantier identité visuelle, construit après).
- **Anti-objectifs** :
  - faire piloter le site gratuit de Remaker par l'appli : c'est contraire à ses conditions d'utilisation, et fragile ;
  - lire les pages Google « à la main » : interdit, et casse souvent ;
  - perdre une image parce que le site d'origine l'a retirée : chaque image est recopiée dans notre stockage.

## 3. Contraintes

- **Gratuit, sans compte et sans clé** : on interroge les API publiques de Wikimedia. Leur règlement demande un `User-Agent` explicite : on met un nom de client générique, sans nom ni adresse e-mail de l'animateur.
- **Les quiz sont privés** (décision de l'animateur) : les images collées depuis Google sont utilisées pour des soirées entre amis.
- **Le stockage reste celui d'aujourd'hui** : bucket `media`, clés opaques `<uuid>.<ext>`, 4 Mo maximum par image, JPEG, PNG, WebP ou GIF.
- **Contraintes déjà posées** : interface en français ; toutes les routes et actions réservées à l'animateur (`requireHost`) ; Next 16 (`proxy.ts`, params en Promise, cacheComponents) ; tests Vitest sous `tests/`.

## 4. Approches considérées

- **A. Tout dans l'atelier, version gratuite** (retenue) : suggestions Wikimedia, collage, glisser-déposer, fichier ou lien, cadrage, étape Remaker guidée, dépôt du résultat, remplissage automatique.
- **B. A, plus des duos et photos proposés par Claude Code sous forme de pack importé** : plus puissant, prévu ensuite.
- **C. Automatiser Remaker gratuitement** : écartée, pour les conditions d'utilisation et la fragilité. Piste future, payante : l'API officielle de Remaker par crédits, de l'ordre de 2,50 $ pour 150 swaps selon des sites tiers, ou un modèle sur Replicate.
- **Recherche Google Images via un service tiers** (SerpApi, Serper.dev) : étudiée puis écartée par l'animateur, car SerpApi a bloqué la vérification du numéro de téléphone. Elle pourra revenir plus tard, comme une deuxième source à côté de Wikimedia.

## 5. Le parcours (une seule page, de haut en bas)

1. **Les deux personnes** :
   - un champ par personne, par exemple « Mimie Mathy » ;
   - le prénom et le nom sont déduits : le premier mot est le prénom, le reste est le nom (« Jean-Claude Van Damme » donne « Jean-Claude » et « Van Damme ») ;
   - le prénom et le nom restent modifiables séparément, comme aujourd'hui.
2. **Les photos** (par personne) :
   - **Chercher** lance la recherche Wikimedia sur le nom, et la requête est modifiable ;
   - en premier vient la photo principale de l'article Wikipédia en français, s'il existe, puis les photos de Wikimedia Commons qui correspondent au nom ;
   - environ 8 vignettes à la fois, avec un bouton « Plus de résultats » ;
   - un clic sur une vignette choisit la photo ;
   - si rien ne convient, le message invite à chercher sur Google Images et à coller l'image ici. Un lien ouvre directement la recherche Google Images du nom dans un nouvel onglet ;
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
  - elle appelle Wikimedia côté serveur ;
  - photo principale de l'article : l'API REST de fr.wikipedia (`page/summary`), qui suit les redirections ;
  - photos Commons : l'API `action=query` de commons.wikimedia.org, recherche dans l'espace des fichiers, avec `imageinfo` pour obtenir une vignette (environ 300 px) et une version moyenne (environ 1200 px de large, pour rester léger) ;
  - on ne garde que les JPEG, PNG et WebP : pas de SVG, de PDF ni de vidéo ;
  - une liste réduite est renvoyée (vignette, URL de la version moyenne, titre, dimensions), sans doublon ;
  - la transformation des réponses Wikimedia est une fonction pure, testée ;
  - en cas d'erreur réseau, un message en français s'affiche et le collage reste possible.
- **Récupération d'une image distante** (vignette choisie ou lien collé) : une route réservée à l'animateur télécharge l'image côté serveur et la renvoie au navigateur, ce qui évite le CORS. Les liens collés depuis Google pointent vers n'importe quel site. La route doit :
  - accepter seulement `http`/`https` ;
  - refuser les adresses locales ou privées (garde-fou contre le SSRF), y compris après les redirections ;
  - avoir un délai maximal et une taille maximale ;
  - vérifier le vrai type par les premiers octets (JPEG, PNG, WebP, GIF), pas seulement l'en-tête ;
  - si l'image refuse le téléchargement, afficher « Copie l'image (clic droit, Copier l'image) puis colle-la ici ».
- **Collage** : écouter l'événement `paste` sur la zone ou la page, récupérer `clipboardData.files` ou les éléments `image/*`.
- **Téléchargement des photos cadrées** pour Remaker : générer le fichier côté navigateur, sans aller-retour serveur.
- **Fonctions pures testées** : découpage prénom/nom, transformation des réponses Wikimedia, validation d'URL (schéma, IP privées), détection du type par les octets.
- **Aucune nouvelle variable d'environnement.**

## 7. Choix faits par Claude (à corriger si besoin)

- **La limite de Vercel** : une réponse de fonction ne peut pas dépasser 4,5 Mo. La route de récupération plafonne donc l'image distante à environ 4 Mo. Pour Wikimedia, on demande la version moyenne plutôt que l'original.
- **Le résultat de Remaker n'est pas recadré** : il garde le cadrage de la photo « Original Image », qui est déjà cadrée. Il passe seulement par `resizeImage`.
- **Chaque image échangée est étiquetée selon son sens** (« Visage de Mimie sur Teddy »). Le modèle de données ne change pas (`swapImages` : 1 ou 2).
- **L'écran est pensé d'abord pour le PC**, à cause de Remaker et du Ctrl+V. Sur téléphone, il reste utilisable avec le choix de fichier et l'appareil photo.
- **En édition**, les images déjà enregistrées s'affichent et peuvent être remplacées ; le recadrage ne s'applique qu'aux nouvelles images.
- **Le cadrage ne garde pas l'image d'origine** : seul le résultat cadré est stocké.
- **Le lien « Chercher sur Google Images »** ouvre simplement `https://www.google.com/search?tbm=isch&q=<nom>` dans un nouvel onglet : aucune lecture de Google par l'appli.

## 8. Laissé au constructeur

- La mise en page exacte de l'écran, le format du cadre et l'ergonomie du zoom.
- Le nombre de résultats et la pagination.
- Le découpage en composants (par exemple `PersonPicker`, `PhotoSearch`, `CropBox`, `RemakerStep`).
