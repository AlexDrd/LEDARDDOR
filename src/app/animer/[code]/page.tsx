import { Suspense } from 'react'
import { Remote } from './remote'

async function CodeGate({ params }: { params: Promise<{ code: string }> }) {
  const { code } = await params
  return <Remote code={decodeURIComponent(code).trim().toUpperCase()} />
}

export default function AnimerCodePage({ params }: { params: Promise<{ code: string }> }) {
  return (
    <Suspense fallback={<main className="flex min-h-dvh items-center justify-center bg-[#1F2F3A] text-2xl text-white">Chargement…</main>}>
      <CodeGate params={params} />
    </Suspense>
  )
}
