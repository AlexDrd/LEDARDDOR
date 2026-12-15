import type { Metadata } from 'next'
import { TvFollower } from './tv-follower'

export const metadata: Metadata = { title: 'Le Dard d’Or — Télé' }

/** Page publique à ouvrir une fois sur le navigateur de la télé : elle suit la soirée en cours toute seule. */
export default function TvPage() {
  return <TvFollower />
}
