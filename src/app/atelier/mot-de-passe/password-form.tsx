'use client'

import Link from 'next/link'
import { useActionState } from 'react'
import { setPassword, type SetPasswordState } from './actions'

const field = 'rounded-2xl border-2 border-[#B8864B] bg-[#2a3d4a] px-4 py-3 text-lg text-white focus:outline-none'

export function PasswordForm({ email }: { email: string }) {
  const [state, action, pending] = useActionState<SetPasswordState, FormData>(setPassword, { status: 'idle' })
  return (
    <form action={action} className="flex w-full max-w-sm flex-col gap-4">
      {/* Champ identifiant (caché) : les gestionnaires de mots de passe enregistrent ainsi le bon compte. */}
      <input type="email" name="username" autoComplete="username" value={email} readOnly hidden />
      <input type="password" name="password" required minLength={8} maxLength={72} autoComplete="new-password" placeholder="Nouveau mot de passe (8 caractères min.)" className={field} />
      <input type="password" name="confirm" required autoComplete="new-password" placeholder="Confirmer le mot de passe" className={field} />
      <button type="submit" disabled={pending} className="rounded-2xl bg-[#B8864B] px-5 py-4 text-xl font-bold text-[#1F2F3A] disabled:opacity-50">
        Enregistrer
      </button>
      {state.status === 'done' && (
        <p role="status">
          Mot de passe enregistré. Désormais : e-mail + mot de passe, sans lien par mail.{' '}
          <Link href="/animer" className="underline">Retour</Link>
        </p>
      )}
      {state.status === 'short' && <p role="alert" className="text-red-300">De 8 à 72 caractères.</p>}
      {state.status === 'mismatch' && <p role="alert" className="text-red-300">Les deux mots de passe sont différents.</p>}
      {state.status === 'error' && <p role="alert" className="text-red-300">Refusé par Supabase : {state.message}</p>}
    </form>
  )
}
