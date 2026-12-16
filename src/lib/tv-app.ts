/**
 * Appli « Écran télé » : la page /tv installée sur le téléphone qui sert d'écran (dupliqué sur la Chromecast).
 * Ouverte en plein écran par Android (pas par le plein écran de Chrome, qui annule la réduction de la page).
 */

const ICON_SIZES = [192, 512] as const

export function iconSize(param: string): number | null {
  const n = Number(param)
  return (ICON_SIZES as readonly number[]).includes(n) ? n : null
}

export function tvManifest() {
  return {
    name: 'Le Dard d’Or — Écran télé',
    short_name: 'Dard d’Or Télé',
    description: 'L’écran de la soirée, à dupliquer sur la télé.',
    start_url: '/tv',
    scope: '/tv',
    display: 'fullscreen',
    orientation: 'landscape',
    background_color: '#2B0710',
    theme_color: '#2B0710',
    icons: ICON_SIZES.map((s) => ({ src: `/api/tv/icon/${s}`, sizes: `${s}x${s}`, type: 'image/png', purpose: 'any' })),
  }
}
