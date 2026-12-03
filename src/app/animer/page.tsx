import Link from 'next/link'
import { connection } from 'next/server'
import { Suspense } from 'react'
import { requireHost } from '@/server/auth'
import { getDeps } from '@/server/deps'

async function ActiveGames() {
  await connection() // données par requête, jamais prérendues
  await requireHost()
  const games = await getDeps().store.listActiveGames()
  if (games.length === 0) {
    return (
      <p className="text-center text-lg text-white/80">
        Aucune partie en cours. Créez-en une depuis l&apos;écran de la télé (<Link href="/ecran" className="underline">/ecran</Link>).
      </p>
    )
  }
  const labels = { lobby: 'Salon', playing: 'En cours', ended: 'Terminée' } as const
  return (
    <ul className="flex w-full max-w-md flex-col gap-3">
      {games.map((g) => (
        <li key={g.code}>
          <Link
            href={`/animer/${g.code}`}
            className="flex min-h-16 items-center justify-between rounded-2xl bg-white/10 px-5 py-3 active:bg-white/20"
          >
            <span className="text-3xl font-bold tracking-widest text-[#B8864B]">{g.code}</span>
            <span className="text-lg">{labels[g.state.phase]}</span>
          </Link>
        </li>
      ))}
    </ul>
  )
}

export default function AnimerPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center gap-6 bg-[#1F2F3A] p-6 pt-12 text-white">
      <h1 className="text-3xl font-bold text-[#B8864B]">Le Dard d&apos;Or</h1>
      <h2 className="text-xl">Parties en cours</h2>
      <Suspense fallback={<p>Chargement…</p>}>
        <ActiveGames />
      </Suspense>
    </main>
  )
}
