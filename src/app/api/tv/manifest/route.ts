import { tvManifest } from '@/lib/tv-app'

/** Fiche d'installation de l'appli « Écran télé » (déclarée seulement par la page /tv). */
export function GET() {
  return Response.json(tvManifest(), { headers: { 'Content-Type': 'application/manifest+json' } })
}
