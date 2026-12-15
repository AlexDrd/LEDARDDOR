/** Logique du menu organisateur ☰ (sans rendu : testée à part du composant). */

/** Soirée ouverte, telle que la renvoie GET /api/host/games (les terminées n'y sont pas). */
export type OpenGame = { code: string; phase: 'lobby' | 'playing' }

export const PHASE_LABEL: Record<OpenGame['phase'], string> = { lobby: 'Salon', playing: 'En cours' }

/**
 * Soirée détaillée en tête du menu : sur une télécommande `/animer/CODE`, celle de la page (si elle est encore ouverte) ;
 * sinon la plus récente. `games` arrive trié du plus récent au plus ancien.
 */
export function focusGame(games: readonly OpenGame[], pathname: string): { focus: OpenGame | null; others: OpenGame[] } {
  const code = routeCode(pathname)
  const focus = (code ? games.find((g) => g.code === code) : undefined) ?? games[0] ?? null
  return { focus, others: games.filter((g) => g !== focus) }
}

/** Code de la soirée d'une télécommande `/animer/CODE[/…]`, en majuscules ; null ailleurs ou si l'adresse est mal encodée. */
export function routeCode(pathname: string): string | null {
  const here = /^\/animer\/([^/]+)/.exec(pathname)?.[1]
  if (!here) return null
  try {
    return decodeURIComponent(here).toUpperCase()
  } catch {
    return null
  }
}

export type MenuEntry = 'soiree' | 'nouvelle' | 'atelier' | 'compte'

/** Entrée du menu qui correspond à la page affichée (mise en évidence) ; null hors des pages organisateur. */
export function activeEntry(pathname: string): MenuEntry | null {
  if (/^\/animer(\/|$)/.test(pathname)) return 'soiree'
  if (pathname === '/ecran') return 'nouvelle'
  if (/^\/atelier\/mot-de-passe(\/|$)/.test(pathname)) return 'compte'
  if (/^\/atelier(\/|$)/.test(pathname)) return 'atelier'
  return null
}

/** Invitation à envoyer : le lien pour jouer (`url`) et, dans le texte, celui de l'écran pour un invité à distance. */
export function inviteMessage(origin: string, code: string): { title: string; text: string; url: string } {
  const c = encodeURIComponent(code)
  return {
    title: 'Le Dard d’Or',
    text: `Rejoins ma soirée Le Dard d’Or (code ${code}) !\nRegarde l'écran : ${origin}/ecran/${c}\nJoue ici :`,
    url: `${origin}/jouer/${c}`,
  }
}
