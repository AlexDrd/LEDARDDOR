'use client'

import { useEffect, useRef, useState } from 'react'

type Result = 'won' | 'wrong' | 'closed' | 'too_late'

const MESSAGES: Record<Result, string> = {
  wrong: 'Raté, réessaie !',
  won: 'Bravo, ton équipe marque !',
  too_late: 'Trop tard !',
  closed: 'Trop tard !',
}

/**
 * `calc` : calcul mental, plusieurs calculs à la suite dans le même champ (le clavier reste ouvert).
 * `n` = numéro du calcul affiché, envoyé avec la réponse : elle n'est jamais comptée pour le suivant.
 */
export function SpeedAnswerInput({ code, token, calc }: { code: string; token: string; calc?: { n: number; q: string } }) {
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  // Calcul suivant : champ vide.
  const [seen, setSeen] = useState(calc?.n)
  if (seen !== calc?.n) {
    setSeen(calc?.n)
    setText('')
  }
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current)
  }, [])

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    const value = text.trim()
    if (!value || sending) return
    setSending(true)
    try {
      const res = await fetch(`/api/games/${code}/answer`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ token, text: value, ...(calc ? { n: calc.n } : {}) }),
      })
      if (!res.ok) throw new Error('answer')
      const { result } = (await res.json()) as { result: Result }
      setMessage(calc && result === 'won' ? 'Bravo, un point !' : MESSAGES[result])
      if (timer.current) clearTimeout(timer.current)
      if (result === 'wrong' || calc) {
        // Ne vide que si le joueur n'a pas déjà retapé autre chose pendant l'envoi.
        setText((cur) => (cur.trim() === value ? '' : cur))
        timer.current = setTimeout(() => setMessage(null), 2000)
      }
    } catch {
      setMessage('Envoi impossible, réessaie.')
    } finally {
      setSending(false)
      inputRef.current?.focus()
    }
  }

  return (
    <form onSubmit={submit} className="flex w-full flex-col gap-3">
      {calc ? <p className="gold-text whitespace-nowrap text-center font-display text-[clamp(1.5rem,9vw,2.5rem)] font-black tabular-nums">{calc.q} = ?</p> : null}
      <input
        ref={inputRef}
        value={text}
        onChange={(e) => setText(e.target.value)}
        autoFocus
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="words"
        inputMode={calc ? 'decimal' : undefined}
        enterKeyHint="send"
        placeholder="Ta réponse"
        aria-label="Ta réponse"
        className="w-full rounded-2xl border-2 border-gold bg-bordeaux px-5 py-4 text-xl text-cream placeholder:text-cream/40 focus:outline-none"
      />
      <button
        type="submit"
        onPointerDown={(e) => e.preventDefault()}
        disabled={sending || !text.trim()}
        className="w-full rounded-2xl bg-gold px-5 py-4 text-xl font-bold text-velvet disabled:opacity-50"
      >
        Envoyer
      </button>
      <p role="status" className="min-h-8 text-center text-xl font-semibold text-gold">{message}</p>
    </form>
  )
}
