import { ImageResponse } from 'next/og'
import { iconSize } from '@/lib/tv-app'

/** Icône de l'appli « Écran télé » : un écran doré sur fond bordeaux (192 ou 512 px). */
export async function GET(_req: Request, { params }: { params: Promise<{ size: string }> }) {
  const size = iconSize((await params).size)
  if (!size) return new Response('Taille inconnue', { status: 404 })
  const u = size / 100
  return new ImageResponse(
    (
      <div style={{ width: '100%', height: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', background: '#2B0710' }}>
        <div style={{ width: 64 * u, height: 40 * u, border: `${4 * u}px solid #E8C77A`, borderRadius: 6 * u, display: 'flex', alignItems: 'center', justifyContent: 'center', color: '#E8C77A', fontSize: 20 * u, fontWeight: 900 }}>
          D’O
        </div>
        <div style={{ width: 24 * u, height: 4 * u, marginTop: 3 * u, background: '#C9A24B', borderRadius: 2 * u }} />
      </div>
    ),
    { width: size, height: size },
  )
}
