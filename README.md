# Le Dard d'Or

Quiz de soirée en ligne (Next.js + Supabase).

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
