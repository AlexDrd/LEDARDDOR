/** Pseudo du dernier salon rejoint sur ce téléphone, proposé à la soirée suivante. */
export const PSEUDO_COOKIE = 'ledarddor_pseudo'
/** Posé par le serveur (Safari efface le stockage local après 7 jours sans visite) ; 400 jours : le maximum des navigateurs. */
export const PSEUDO_COOKIE_DAYS = 400
/** Pseudo relu du cookie : 20 caractères au plus, comme au salon ; vide ou absent : undefined. */
export const readPseudo = (value: string | undefined): string | undefined => value?.trim().slice(0, 20) || undefined
