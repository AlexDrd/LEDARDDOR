# Le Dard d'Or

Quiz de soirée en ligne (Next.js + Supabase).

Formats disponibles : Swap Face, Drapeaux, Comparaison, Classement, Juste Prix, Duel.

## Prérequis

- Node.js 20 ou plus récent (testé avec Node 24) et npm
- Un projet Supabase (base Postgres, authentification, Realtime) avec l'URL du projet, la clé `anon` et la clé `service_role`

## Installation

```bash
npm install
cp .env.example .env.local
```

Renseigner ensuite dans `.env.local` :

- `NEXT_PUBLIC_SUPABASE_URL` et `NEXT_PUBLIC_SUPABASE_ANON_KEY` : URL et clé publique du projet Supabase
- `SUPABASE_SERVICE_ROLE_KEY` : clé `service_role` (serveur uniquement, ne jamais l'exposer)
- `HOST_EMAIL` : adresse e-mail de l'animateur
- `CRON_SECRET` : secret partagé pour les tâches planifiées

## Développement

```bash
npm run dev
```

L'application est disponible sur http://localhost:3000.

## Tests

```bash
npm test
```

## Autres commandes

- `npm run build` : build de production
- `npm run lint` : analyse statique

## Configuration de l'authentification (à faire une fois)

Après la première connexion réussie de l'animateur, désactiver « Allow new users to sign up » dans Supabase (Authentication > Sign In / Providers). L'application refuse déjà toute adresse différente de `HOST_EMAIL`, mais cela ferme aussi l'inscription côté Supabase.

## Créer un Swap Face (création assistée)

Dans l'atelier (`/atelier`), le formulaire Swap Face se remplit en 5 étapes : les deux personnes, leurs photos, le cadrage, l'échange dans Remaker, puis la vérification.

- Un seul champ « Personne » par personne : en tapant (2 caractères minimum), l'application propose des personnes de Wikipédia, même avec une faute d'orthographe (« Fabien Barthes » donne « Fabien Barthez »). Choisir une proposition remplit le prénom et le nom (Wikidata), lance la recherche de photos et ouvre la photo principale dans le cadrage. Le texte tapé reste utilisable pour une personne absente de Wikipédia : il est alors découpé en prénom et nom. Le lien « Modifier » corrige le prénom et le nom, « Chercher une autre photo » rouvre la recherche de photos (Wikimedia, sans clé d'API).
- On peut aussi coller une image (Ctrl+V) depuis Google Images, déposer un fichier, prendre une photo ou donner un lien.
- Chaque photo est cadrée en carré puis enregistrée sous un nom parlant (ex. `teddy-riner.jpg`).
- Dans Remaker (https://remaker.ai/face-swap-free/) : *Original Image* = la photo du corps, *Target face* = la photo du visage. Le résultat est déposé tel quel dans le formulaire.

## Déploiement (Vercel)

1. Dans Vercel, importer le dépôt GitHub (le framework Next.js est détecté automatiquement).
2. Ajouter les variables d'environnement, pour **Production** et **Preview**, avec les mêmes valeurs que `.env.local` : `NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `HOST_EMAIL`, `CRON_SECRET`. Ne jamais les committer. `SUPABASE_DB_URL` ne sert qu'à appliquer les migrations en local, il n'est pas nécessaire sur Vercel.
3. Dans Supabase > Authentication > URL Configuration :
   - Site URL : `https://<domaine>`
   - Redirect URLs : ajouter `https://<domaine>/**` (garder `http://localhost:3000/**` pour le développement local). Sans cela, le lien magique ne revient pas sur le site de production.

### Région des fonctions

`vercel.json` fixe `"regions": ["dub1"]` : la région des fonctions Vercel doit correspondre à celle du projet Supabase (eu-west-1, Irlande, donne `dub1`). Si le projet Supabase change de région, adapter cette valeur.

### Cron de maintien Supabase

`vercel.json` déclenche `/api/cron/keepalive` tous les jours à 08:00 UTC. Vercel envoie automatiquement `Authorization: Bearer $CRON_SECRET` lorsque la variable `CRON_SECRET` est définie. Cette tâche empêche le projet Supabase gratuit de se mettre en pause après 7 jours d'inactivité.

Vérification manuelle :

```bash
curl -H "Authorization: Bearer $CRON_SECRET" https://<domaine>/api/cron/keepalive
```

La réponse attendue est `200` avec `{"ok":true}`.

### Avant la répétition : nettoyage

Le projet Supabase est partagé : supprimer les parties de démonstration ou de test, ainsi que les quiz et thèmes de test, avant la répétition.

Ne pas modifier un quiz pendant qu'une partie qui l'utilise est en cours.

### Répétition générale

- [ ] Ordinateur sur `/ecran`, casté sur la télé.
- [ ] Téléphone de l'animateur sur `/animer`.
- [ ] Au moins 3 téléphones, dont un en 4G, qui rejoignent par QR code.
- [ ] Quiz complet joué de bout en bout.
- [ ] Un téléphone verrouillé puis rouvert en pleine question se resynchronise.
- [ ] Révélation (étape 2) d'un Swap Face gagné, vérifiée à la résolution réelle du cast : tout tient à l'écran.
- [ ] Un iPhone qui répond plusieurs fois de suite : le clavier reste affiché.
- [ ] Connexion animateur sur l'ordinateur et sur le téléphone, chacune depuis son propre navigateur.
- [ ] Une coupure réseau volontaire sur l'ordinateur de la télé : l'écran se rétablit tout seul.
