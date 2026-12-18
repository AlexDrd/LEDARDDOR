/**
 * Écran télé affiché par un téléphone (dupliqué sur une Chromecast) : page dessinée comme sur une télé 1080p
 * puis réduite pour tenir, et pas de mise en veille. Pas de plein écran de Chrome : il annule la réduction.
 */

/** Écran de téléphone (côté le plus long sous 1200 px CSS) ; un ordinateur ou une télé n'est pas concerné. */
export function isSmallScreen(width: number, height: number): boolean {
  return Math.max(width, height) < 1200
}

/** Vrai téléphone : petit écran touché du doigt (un PC à la souris, même agrandi par Windows, n'en est pas un). */
export function isPhone(width: number, height: number, touch: boolean): boolean {
  return touch && isSmallScreen(width, height)
}

/** Largeur de page à imposer : 1080 px de haut à l'horizontale, jamais moins large qu'une télé (1920) ; null à la verticale. */
export function virtualWidth(width: number, height: number): number | null {
  if (width < height) return null
  return Math.max(1920, Math.round((1080 * width) / height))
}

/**
 * Sur un téléphone, impose la largeur de page (balise viewport) pour que l'écran télé tienne en entier,
 * et la recalcule à chaque rotation. Renvoie de quoi rétablir la balise d'origine.
 */
export function fitTvViewport(): () => void {
  const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]')
  if (!meta || !isSmallScreen(screen.width, screen.height)) return () => {}
  const original = meta.content
  const apply = () => {
    // À la verticale (avant la rotation, ou pour installer l'appli) : la page reste normale.
    const width = virtualWidth(screen.width, screen.height)
    const content = width === null ? original : `width=${width}`
    if (meta.content !== content) meta.content = content
  }
  apply()
  window.addEventListener('resize', apply)
  return () => {
    window.removeEventListener('resize', apply)
    meta.content = original
  }
}

/** Empêche l'écran de s'éteindre tant que la page est affichée (reprise au retour sur l'onglet). Renvoie l'arrêt. */
export function keepAwake(): () => void {
  type Lock = { release(): Promise<void> }
  const wakeLock = (navigator as Navigator & { wakeLock?: { request(type: 'screen'): Promise<Lock> } }).wakeLock
  if (!wakeLock) return () => {}
  let lock: Lock | null = null
  let stopped = false
  const acquire = () => {
    if (stopped || document.visibilityState !== 'visible') return
    wakeLock.request('screen').then((l) => {
      if (stopped) void l.release()
      else lock = l
    }).catch(() => {})
  }
  acquire()
  document.addEventListener('visibilitychange', acquire)
  return () => {
    stopped = true
    document.removeEventListener('visibilitychange', acquire)
    void lock?.release().catch(() => {})
  }
}
