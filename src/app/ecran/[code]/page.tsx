import { Suspense } from 'react'
import { Screen } from './screen'

type Props = { params: Promise<{ code: string }>; searchParams: Promise<{ cast?: string }> }

/** `?cast=1` : écran diffusé depuis le téléphone (Chromecast), lancé sans clic. */
async function CodeGate({ params, searchParams }: Props) {
  const [{ code }, { cast }] = await Promise.all([params, searchParams])
  return <Screen code={decodeURIComponent(code).trim().toUpperCase()} autoLaunch={cast === '1'} />
}

export default function EcranCodePage({ params, searchParams }: Props) {
  return (
    <Suspense fallback={<main className="flex min-h-dvh items-center justify-center bg-velvet text-5xl text-cream">Chargement…</main>}>
      <CodeGate params={params} searchParams={searchParams} />
    </Suspense>
  )
}
