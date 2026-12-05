'use server'

import { getSessionClient, requireHost } from '@/server/auth'

export type SetPasswordState = { status: 'idle' | 'done' | 'short' | 'mismatch' | 'error'; message?: string }

/** Définit (ou change) le mot de passe de l'animateur connecté. */
export async function setPassword(_prev: SetPasswordState, form: FormData): Promise<SetPasswordState> {
  await requireHost()
  const password = String(form.get('password') ?? '')
  if (password.length < 8 || password.length > 72) return { status: 'short' }
  if (password !== String(form.get('confirm') ?? '')) return { status: 'mismatch' }
  const { error } = await (await getSessionClient()).auth.updateUser({ password, data: { has_password: true } })
  // Message de Supabase (en anglais) : utile si une règle du projet refuse le mot de passe.
  if (error) return { status: 'error', message: error.message }
  return { status: 'done' }
}
