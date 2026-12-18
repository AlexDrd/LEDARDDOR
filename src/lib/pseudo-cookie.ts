import { isAvatar } from './avatars'

/** Pseudo du dernier salon rejoint sur ce téléphone, proposé à la soirée suivante. */
export const PSEUDO_COOKIE = 'ledarddor_pseudo'
/** Emoji choisi avec ce pseudo. */
export const AVATAR_COOKIE = 'ledarddor_emoji'
/** Posé par le serveur (Safari efface le stockage local après 7 jours sans visite) ; 400 jours : le maximum des navigateurs. */
export const PSEUDO_COOKIE_DAYS = 400
/** Emoji relu du cookie ; inconnu ou absent : undefined. */
export const readAvatar = (value: string | undefined): string | undefined => (isAvatar(value) ? value : undefined)
/** Pseudo relu du cookie : 20 caractères au plus, comme au salon ; vide ou absent : undefined. */
export const readPseudo = (value: string | undefined): string | undefined => value?.trim().slice(0, 20) || undefined
