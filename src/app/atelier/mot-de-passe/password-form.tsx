'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { setPassword, type SetPasswordState } from './actions'

const field =
  'rounded-2xl border-2 border-gold/70 bg-black/25 px-4 py-3 text-lg text-cream placeholder:text-cream/40 focus:border-gold-light focus:outline-none'

export function PasswordForm({ email, next, first }: { email: string; next: string; first: boolean }) {
  const [state, action, pending] = useActionState<SetPasswordState, FormData>(setPassword, { status: 'idle' })

  if (state.status === 'done') {
    return (
      <div role="status" className="flex w-full max-w-sm flex-col items-center gap-5 text-center">
        <p className="text-4xl" aria-hidden>✦</p>
        <p className="font-elegant text-2xl italic">Mot de passe enregistré.</p>
        <p className="text-cream/80">
          La prochaine fois : votre e-mail et ce mot de passe, sans lien par mail. Votre téléphone peut aussi le retenir.
        </p>
        <Link href={next} className="gold-button w-full rounded-full px-5 py-4 text-xl font-bold uppercase tracking-[0.12em]">
          Continuer
        </Link>
      </div>
    )
  }

  return (
    <form action={action} className="flex w-full max-w-sm flex-col gap-4">
      {first ? (
        <p className="text-center font-elegant text-xl italic text-cream/90">
          Dernière étape : choisissez un mot de passe et vous ne recevrez plus jamais d&apos;e-mail pour vous connecter.
        </p>
      ) : null}
      <p className="text-center text-sm text-cream/60">{email}</p>
      {/* Champ identifiant (caché) : les gestionnaires de mots de passe enregistrent ainsi le bon compte. */}
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      <input type="password" name="password" required minLength={8} maxLength={72} autoComplete="new-password" placeholder="Nouveau mot de passe (8 caractères min.)" className={field} />
      <input type="password" name="confirm" required autoComplete="new-password" placeholder="Confirmer le mot de passe" className={field} />
      <button type="submit" disabled={pending} className="gold-button rounded-full px-5 py-4 text-xl font-bold uppercase tracking-[0.12em] disabled:opacity-50">
        Enregistrer
      </button>
      {state.status === 'short' && <p role="alert" className="text-red-300">De 8 à 72 caractères.</p>}
      {state.status === 'mismatch' && <p role="alert" className="text-red-300">Les deux mots de passe sont différents.</p>}
      {state.status === 'error' && <p role="alert" className="text-red-300">Refusé par Supabase : {state.message}</p>}
      <Link href={next} className="text-center text-sm text-cream/60 underline underline-offset-4">
        {first ? 'Plus tard' : 'Retour'}
      </Link>
    </form>
  )
}
