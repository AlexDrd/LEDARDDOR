import { mediaUrl } from '@/client/media'

/**
 * Emoji d'un joueur. Deux sortes d'identifiants :
 * un fichier de l'organisateur (« doge-bonk.gif », rangé dans `media/emojis/`), ou un emoji classique, en réserve.
 */
export const CLASSIC: Readonly<Record<string, string>> = {
  dino: '🦖', licorne: '🦄', poulpe: '🐙', crotte: '💩', robot: '🤖', fantome: '👻', alien: '👽', coq: '🐓', requin: '🦈', paresseux: '🦥',
  fromage: '🧀', croissant: '🥐', aubergine: '🍆', cactus: '🌵', fusee: '🚀', cowboy: '🤠', cerveau: '🧠', feu: '🔥', couronne: '👑', clown: '🤡',
}
const CLASSIC_IDS = Object.keys(CLASSIC)

const FILE = /^[a-z0-9][a-z0-9-]{0,50}\.(gif|webp|png|jpg)$/
/** Nom de fichier sans surprise : c'est lui qui finit dans l'adresse de l'image. */
export const isAvatarFile = (id: string): boolean => FILE.test(id)
export const avatarPath = (file: string) => `emojis/${file}`
export const isAvatar = (id: unknown): id is string => typeof id === 'string' && (Object.hasOwn(CLASSIC, id) || isAvatarFile(id))

/** Les emojis proposés : ceux de l'organisateur, puis les classiques. */
export const offeredAvatars = (files: readonly string[]): string[] => [...files.filter(isAvatarFile), ...CLASSIC_IDS]

/** Adresse de l'image ; `null` pour un emoji classique. */
export const avatarSrc = (id: string): string | null => (isAvatarFile(id) ? mediaUrl(avatarPath(id)) : null)
/** « doge-bonk.gif » : « doge bonk ». */
export const avatarLabel = (id: string): string => id.replace(/\.[a-z]+$/, '').replaceAll('-', ' ')

/** Libre : personne ne l'a. Seulement quand il n'en reste plus aucun, on peut partager (sinon l'invité resterait dehors). */
export const isFree = (id: string, taken: readonly string[], offered: readonly string[]): boolean =>
  !taken.includes(id) || offered.every((o) => taken.includes(o))

/** Un emoji libre au hasard. */
export function freeAvatar(taken: readonly string[], offered: readonly string[], rand: () => number = Math.random): string {
  const pool = offered.filter((o) => isFree(o, taken, offered))
  return pool[Math.min(pool.length - 1, Math.floor(rand() * pool.length))]
}
