'use client'

import { useActionState, useState } from 'react'
import { sendMagicLink, signInWithPassword, type LoginState, type PasswordLoginState } from './actions'

const field = 'rounded-2xl border-2 border-[#B8864B] bg-[#2a3d4a] px-4 py-3 text-lg text-white focus:outline-none'
const primary = 'rounded-2xl bg-[#B8864B] px-5 py-4 text-xl font-bold text-[#1F2F3A] disabled:opacity-50'

export function LoginForm({ callbackError, next }: { callbackError: boolean; next: string }) {
  const [pw, pwAction, pwPending] = useActionState<PasswordLoginState, FormData>(signInWithPassword, { status: 'idle' })
  const [link, linkAction, linkPending] = useActionState<LoginState, FormData>(sendMagicLink, { status: 'idle' })
  const [showLink, setShowLink] = useState(callbackError)

  return (
    <main className="flex min-h-dvh flex-1 flex-col items-center justify-center gap-8 bg-[#1F2F3A] p-8 text-white">
      <form action={pwAction} className="flex w-full max-w-sm flex-col gap-4">
        <h1 className="text-3xl font-bold text-[#B8864B]">Le Dard d&apos;Or</h1>
        <p>Connexion animateur</p>
        <input type="hidden" name="suite" value={next} />
        <input type="email" name="email" required autoComplete="username" placeholder="votre@email.fr" className={field} />
        <input type="password" name="password" required autoComplete="current-password" placeholder="Mot de passe" className={field} />
        <button type="submit" disabled={pwPending} className={primary}>Se connecter</button>
        {pw.status === 'invalid' && <p role="alert" className="text-red-300">Identifiant ou mot de passe incorrect.</p>}
        {pw.status === 'error' && <p role="alert" className="text-red-300">Connexion impossible. Réessayez.</p>}
      </form>

      {showLink ? (
        <form action={linkAction} className="flex w-full max-w-sm flex-col gap-3 border-t border-white/20 pt-6">
          <p className="text-white/80">Pas encore de mot de passe, ou oublié ? Recevez un lien de connexion, puis définissez votre mot de passe depuis « Animer ».</p>
          {callbackError && <p role="alert" className="text-red-300">La connexion par lien a échoué. Demandez un nouveau lien et ouvrez-le dans le même navigateur.</p>}
          <input type="hidden" name="suite" value={next} />
          <input type="email" name="email" required autoComplete="username" placeholder="votre@email.fr" className={field} />
          <button type="submit" disabled={linkPending} className="rounded-2xl border-2 border-[#B8864B] px-5 py-3 text-lg font-bold disabled:opacity-50">
            Envoyer le lien
          </button>
          {link.status === 'sent' && <p>Lien envoyé. Ouvrez-le dans le même navigateur que celui où vous l&apos;avez demandé.</p>}
          {link.status === 'refused' && <p role="alert" className="text-red-300">Cette adresse n&apos;est pas autorisée.</p>}
          {link.status === 'error' && <p role="alert" className="text-red-300">Envoi impossible. Réessayez.</p>}
        </form>
      ) : (
        <button type="button" onClick={() => setShowLink(true)} className="text-white/70 underline underline-offset-4">
          Première connexion ou mot de passe oublié ?
        </button>
      )}
    </main>
  )
}
