import Link from 'next/link'
import { connection } from 'next/server'
import { Suspense } from 'react'
import { requireHost } from '@/server/auth'
import { getDeps } from '@/server/deps'
import { Brand } from '@/components/theme/Brand'
import { Stage } from '@/components/theme/Stage'
import { CloseGameButton } from './close-game-button'

const labels = { lobby: 'Salon', playing: 'En cours', ended: 'Terminée' } as const

async function ActiveGames() {
  await connection() // données par requête, jamais prérendues
  await requireHost()
  const [latest, ...others] = await getDeps().store.listActiveGames()
  if (!latest) return <p className="text-center text-lg text-cream/80">Aucune partie en cours.</p>
  return (
    <div className="flex w-full max-w-md flex-col gap-4">
      <Link
        href={`/animer/${latest.code}`}
        className="gold-button flex flex-col items-center gap-1 rounded-3xl px-5 py-6 active:brightness-90"
      >
        <span className="text-xl font-bold uppercase tracking-[0.15em]">Prendre le contrôle</span>
        <span className="font-display text-5xl font-black tracking-[0.2em]">{latest.code}</span>
        <span className="font-elegant text-lg italic">{labels[latest.state.phase]}</span>
      </Link>
      <CloseGameButton codes={[latest.code]} label="Fermer cette partie" className="self-center" />
      {others.length ? (
        <>
          <div className="mt-2 flex items-center justify-between gap-3">
            <h2 className="text-lg text-cream/70">Autres parties en cours</h2>
            {others.length > 1 ? <CloseGameButton codes={others.map((g) => g.code)} label="Tout fermer" /> : null}
          </div>
          <ul className="flex flex-col gap-2">
            {others.map((g) => (
              <li key={g.code} className="flex items-center gap-2">
                <Link href={`/animer/${g.code}`} className="flex min-h-14 flex-1 items-center justify-between rounded-2xl border border-gold/40 bg-black/20 px-5 py-2 active:bg-black/30">
                  <span className="font-display text-2xl font-black tracking-[0.2em] text-gold-light">{g.code}</span>
                  <span className="text-base">{labels[g.state.phase]}</span>
                </Link>
                <CloseGameButton codes={[g.code]} />
              </li>
            ))}
          </ul>
        </>
      ) : null}
    </div>
  )
}

/** Tant qu'aucun mot de passe n'est défini, on invite à le faire (fini le lien par e-mail). */
async function PasswordInvite() {
  await connection()
  const { hasPassword } = await requireHost()
  if (hasPassword) {
    return (
      <Link href="/atelier/mot-de-passe" className="text-sm text-cream/60 underline underline-offset-4">
        Changer mon mot de passe
      </Link>
    )
  }
  return (
    <Link
      href="/atelier/mot-de-passe?suite=/animer"
      className="flex w-full max-w-md flex-col gap-1 rounded-2xl border-2 border-dashed border-gold/70 bg-black/20 px-5 py-4 text-center active:bg-black/30"
    >
      <span className="font-bold text-gold-light">Fini les e-mails de connexion</span>
      <span className="text-sm text-cream/80">Définissez votre mot de passe en 10 secondes →</span>
    </Link>
  )
}

export default function AnimerPage() {
  return (
    <Stage drapes="thin" className="flex min-h-dvh flex-col items-center gap-6 px-8 pb-10 pt-10 text-cream">
      <Brand size="sm" tagline="Espace de l'animateur" />
      <Suspense fallback={<p>Chargement…</p>}>
        <ActiveGames />
      </Suspense>
      <Link href="/ecran" className="w-full max-w-md rounded-full border-2 border-gold/80 px-5 py-4 text-center text-lg font-bold uppercase tracking-[0.12em] text-gold-light active:bg-gold/10">
        Nouvelle partie sur cet écran
      </Link>
      <p className="max-w-md text-center text-sm text-cream/60">
        Sur le PC branché à la télé : « Nouvelle partie ». Sur le téléphone : « Prendre le contrôle » (la soirée la plus récente), ou touchez le code d&apos;une autre soirée.
      </p>
      <Suspense fallback={null}>
        <PasswordInvite />
      </Suspense>
      <Link href="/atelier" className="text-sm text-cream/60 underline underline-offset-4">
        Atelier des quiz
      </Link>
    </Stage>
  )
}
