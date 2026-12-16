/**
 * Bouton « Installer l'appli » : Chrome signale qu'une installation est possible (événement `beforeinstallprompt`) ;
 * on garde cette proposition pour ouvrir la fenêtre d'installation au toucher, sans passer par le menu.
 */

export interface InstallPromptEvent {
  preventDefault(): void
  prompt(): Promise<void>
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed' }>
}

export function createInstallStore() {
  let pending: InstallPromptEvent | null = null
  const listeners = new Set<() => void>()
  const notify = () => listeners.forEach((l) => l())
  return {
    subscribe(listener: () => void) {
      listeners.add(listener)
      return () => { listeners.delete(listener) }
    },
    available: () => pending !== null,
    /** Garde la proposition (et empêche le bandeau automatique de Chrome). */
    capture(e: InstallPromptEvent) {
      e.preventDefault()
      pending = e
      notify()
    },
    /** Ouvre la fenêtre d'installation ; une proposition ne sert qu'une fois. */
    async prompt(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
      const e = pending
      if (!e) return 'unavailable'
      pending = null
      notify()
      await e.prompt()
      return (await e.userChoice).outcome
    },
  }
}

export const installStore = createInstallStore()

// Écoute dès le chargement du module : Chrome peut faire sa proposition avant l'affichage du bouton.
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => installStore.capture(e as unknown as InstallPromptEvent))
}

/** Déjà ouverte comme appli installée (plein écran ou fenêtre d'appli) : rien à installer. */
export function runningAsApp(): boolean {
  return window.matchMedia('(display-mode: fullscreen)').matches || window.matchMedia('(display-mode: standalone)').matches
}
