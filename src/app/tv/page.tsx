import type { Metadata } from 'next'
import { TvFollower } from './tv-follower'

// Installable (« Ajouter à l'écran d'accueil ») : s'ouvre en plein écran, à l'horizontale.
export const metadata: Metadata = { title: 'Le Dard d’Or — Télé', manifest: '/api/tv/manifest' }

/** Page publique à ouvrir une fois sur le navigateur de la télé : elle suit la soirée en cours toute seule. */
export default function TvPage() {
  return <TvFollower />
}
