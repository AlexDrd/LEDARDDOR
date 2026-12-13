'use client'

import { useEffect } from 'react'

export const LEAVE_MESSAGE = 'Des modifications ne sont pas enregistrées. Quitter quand même cette page ?'

/**
 * Tant que `active` : demande confirmation avant de quitter la page par un lien (retour de l'atelier, menu…),
 * un rechargement ou la fermeture de l'onglet. Les navigations du code (`router.push` après un enregistrement)
 * ne sont pas concernées. Le bouton « précédent » du navigateur ne peut pas être retenu.
 */
export function useLeaveGuard(active: boolean, message = LEAVE_MESSAGE) {
  useEffect(() => {
    if (!active) return
    const onBeforeUnload = (e: BeforeUnloadEvent) => {
      e.preventDefault()
      e.returnValue = ''
    }
    // Phase de capture sur le document : avant le onClick des <Link> de Next (écouté plus bas, à la racine React).
    const onClick = (e: MouseEvent) => {
      if (e.defaultPrevented || e.button !== 0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return
      const a = (e.target as Element | null)?.closest?.('a[href]')
      if (!a || a.getAttribute('target') === '_blank' || a.hasAttribute('download')) return
      if (a.getAttribute('href')?.startsWith('#')) return
      if (!window.confirm(message)) {
        e.preventDefault()
        e.stopPropagation()
      }
    }
    window.addEventListener('beforeunload', onBeforeUnload)
    document.addEventListener('click', onClick, true)
    return () => {
      window.removeEventListener('beforeunload', onBeforeUnload)
      document.removeEventListener('click', onClick, true)
    }
  }, [active, message])
}
