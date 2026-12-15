# QR code de la soirée sur la page d'accueil — design court (15/12/2026)

## Intention

En soirée, l'accueil (`/`) est souvent ce qu'affiche la télé. Une fois la soirée créée, les invités doivent pouvoir scanner un QR code sur cet écran et arriver directement sur le choix de leur pseudo, sans taper de code. On attend que tout le monde soit connecté avant de lancer : c'est le principe du salon.

## Ce qui est décidé (avec le propriétaire)

- Le bloc « Soirée en cours » (code + QR code) apparaît sur l'accueil **seulement quand une soirée est au salon** (`phase === 'lobby'`). Partie lancée ou terminée : plus de QR (on ne peut plus rejoindre, `joinGame` refuse hors salon).
- Le QR code mène à `<origine du site>/jouer/CODE` : l'invité choisit directement son pseudo.
- Plusieurs soirées ouvertes : la plus récente au salon.
- Sans soirée au salon : l'accueil reste tel qu'aujourd'hui (champ « Code de la soirée », « Animer une soirée », étapes).
- Accepté : tant que la soirée est au salon, quiconque ouvre le site voit le code et peut la rejoindre.

## Approches considérées

1. **Bloc serveur dans l'accueil (retenu)** : un composant serveur sous `Suspense` lit la soirée au salon la plus récente (`listActiveGames`) et affiche code + `QrJoin`. Simple, rien côté client à rafraîchir hors rechargement.
2. Rafraîchissement en direct (abonnement temps réel pour faire apparaître/disparaître le QR sans recharger) : plus lourd ; l'accueil est rechargé ou rouvert quand on lance la soirée. Écarté pour l'instant.
3. Route d'API publique interrogée par le client : redondant avec 1.

## Laissé au constructeur

- Mise en page du bloc dans la scène existante (le QR doit être lisible de loin sur une télé), réutiliser `QrJoin`.
- L'accueil est rendu avec `cacheComponents` : la partie dynamique doit être isolée (`connection()` + `Suspense`), le reste de la page inchangé.
- L'origine du lien (`/jouer/CODE`) se calcule comme sur l'écran télé.
