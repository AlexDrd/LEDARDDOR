import Link from 'next/link'
import { connection } from 'next/server'
import { Suspense } from 'react'
import { requireHost } from '@/server/auth'
import { getDeps } from '@/server/deps'

const labels = { lobby: 'Salon', playing: 'En cours', ended: 'Terminée' } as const

async function ActiveGames() {
  await connection() // données par requête, jamais prérendues
  await requireHost()
  const [latest, ...others] = await getDeps().store.listActiveGames()
  if (!latest) return <p className="text-center text-lg text-white/80">Aucune partie en cours.</p>
  return (
    <div className="flex w-full max-w-md flex-col gap-4">
      <Link
        href={`/animer/${latest.code}`}
        className="flex flex-col items-center gap-1 rounded-3xl bg-[#B8864B] px-5 py-6 text-[#1F2F3A] active:brightness-90"
      >
        <span className="text-2xl font-bold">Prendre le contrôle</span>
        <span className="text-4xl font-bold tracking-widest">{latest.code}</span>
        <span className="text-lg">{labels[latest.state.phase]}</span>
      </Link>
      {others.length ? (
        <>
          <h2 className="mt-2 text-lg text-white/70">Autres parties en cours</h2>
          <ul className="flex flex-col gap-2">
            {others.map((g) => (
              <li key={g.code}>
                <Link href={`/animer/${g.code}`} className="flex min-h-14 items-center justify-between rounded-2xl bg-white/10 px-5 py-2 active:bg-white/20">
                  <span className="text-2xl font-bold tracking-widest text-[#B8864B]">{g.code}</span>
                  <span className="text-base">{labels[g.state.phase]}</span>
                </Link>
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  )
}

export default function AnimerPage() {
  return (
    <main className="flex min-h-dvh flex-col items-center gap-6 bg-[#1F2F3A] p-6 pt-12 text-white">
      <h1 className="text-3xl font-bold text-[#B8864B]">Le Dard d&apos;Or</h1>
      <Suspense fallback={<p>Chargement…</p>}>
        <ActiveGames />
      </Suspense>
      <Link href="/ecran" className="w-full max-w-md rounded-2xl border-2 border-[#B8864B] px-5 py-4 text-center text-xl font-bold active:bg-white/10">
        Nouvelle partie sur cet écran
      </Link>
      <p className="max-w-md text-center text-sm text-white/60">
        Sur le PC branché à la télé : « Nouvelle partie ». Sur le téléphone : « Prendre le contrôle », ou scannez le QR « Animateur » affiché à la télé.
      </p>
      <Link href="/atelier/mot-de-passe" className="text-sm text-white/60 underline underline-offset-4">
        Définir mon mot de passe
      </Link>
    </main>
  )
}
