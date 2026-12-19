import Link from 'next/link'
import { connection } from 'next/server'
import { Suspense } from 'react'
import { requireHost } from '@/server/auth'
import { getDeps } from '@/server/deps'
import { quizTitles } from '@/server/game-service'
import { Brand } from '@/components/theme/Brand'
import { Stage } from '@/components/theme/Stage'
import { CloseGameButton } from './close-game-button'
import { InviteButton } from '@/components/InviteButton'
import { CastButton } from '@/components/CastButton'
import { OrganizerMenu } from '@/components/OrganizerMenu'

const labels = { lobby: 'Salon', playing: 'En cours', ended: 'Terminée' } as const

async function ActiveGames() {
  await connection() // données par requête, jamais prérendues
  await requireHost()
  const games = await getDeps().store.listActiveGames()
  const titles = await quizTitles(getDeps(), games.map((g) => g.quizId))
  const [latest, ...others] = games
  if (!latest) return <p className="text-center text-lg text-cream/80">Aucune soirée en cours.</p>
  return (
    <div className="flex w-full max-w-md flex-col gap-4">
      <section className="flex flex-col items-center gap-3 rounded-3xl border border-gold/50 bg-black/25 p-5 text-center" aria-label="Soirée en cours">
        <p className="text-sm tracking-[0.3em] text-gold-light">SOIRÉE EN COURS · {labels[latest.state.phase].toUpperCase()}</p>
        <p className="font-display text-5xl font-black tracking-[0.2em] gold-text">{latest.code}</p>
        {titles[latest.quizId] ? <p className="max-w-full break-words text-lg">Quiz : <b>{titles[latest.quizId]}</b></p> : null}
        <Link
          href={`/animer/${latest.code}`}
          className="gold-button w-full rounded-full px-5 py-4 text-xl font-bold uppercase tracking-[0.15em] active:brightness-90"
        >
          Piloter
        </Link>
        <a
          href={`/ecran/${latest.code}`}
          target="_blank"
          rel="noopener"
          className="w-full max-w-xs rounded-full border-2 border-gold/80 px-5 py-3 text-lg font-bold text-gold-light active:bg-gold/10"
        >
          📺 Écran télé ↗
        </a>
        <CastButton code={latest.code} className="max-w-xs" />
        <InviteButton code={latest.code} />
        <CloseGameButton codes={[latest.code]} label="Fermer cette soirée" className="self-center" />
      </section>
      {others.length ? (
        <>
          <div className="mt-2 flex items-center justify-between gap-3">
            <h2 className="text-lg text-cream/70">Autres soirées ouvertes</h2>
            {others.length > 1 ? <CloseGameButton codes={others.map((g) => g.code)} label="Tout fermer" /> : null}
          </div>
          <ul className="flex flex-col gap-2">
            {others.map((g) => (
              <li key={g.code} className="flex items-center gap-2">
                <Link href={`/animer/${g.code}`} className="flex min-h-14 min-w-0 flex-1 items-center justify-between gap-3 rounded-2xl border border-gold/40 bg-black/20 px-5 py-2 active:bg-black/30">
                  <span className="font-display text-2xl font-black tracking-[0.2em] text-gold-light">{g.code}</span>
                  <span className="min-w-0 flex-1 truncate text-sm text-cream/70">{titles[g.quizId]}</span>
                  <span className="shrink-0 text-base">{labels[g.state.phase]}</span>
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
      <OrganizerMenu className="absolute left-4 top-4 z-20" />
      <Brand size="sm" tagline="Ma soirée" />
      <Suspense fallback={<p>Chargement…</p>}>
        <ActiveGames />
      </Suspense>
      <div className="flex w-full max-w-md flex-col gap-3">
        <Link href="/ecran" className="w-full rounded-full border-2 border-gold/80 px-5 py-4 text-center text-lg font-bold uppercase tracking-[0.12em] text-gold-light active:bg-gold/10">
          ▶ Nouvelle soirée
        </Link>
        <Link href="/atelier" className="w-full rounded-full border-2 border-gold/50 px-5 py-4 text-center text-lg font-bold uppercase tracking-[0.12em] text-cream active:bg-gold/10">
          ✎ Atelier
        </Link>
      </div>
      <Suspense fallback={null}>
        <PasswordInvite />
      </Suspense>
    </Stage>
  )
}
