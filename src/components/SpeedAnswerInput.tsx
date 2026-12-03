'use client'

import { useEffect, useRef, useState } from 'react'

type Result = 'won' | 'wrong' | 'closed' | 'too_late'

const MESSAGES: Record<Result, string> = {
  wrong: 'Raté, réessaie !',
  won: 'Bravo, ton équipe marque !',
  too_late: 'Trop tard !',
  closed: 'Trop tard !',
}

export function SpeedAnswerInput({ code, token }: { code: string; token: string }) {
  const [text, setText] = useState('')
  const [sending, setSending] = useState(false)
  const [message, setMessage] = useState<string | null>(null)
  const inputRef = useRef<HTMLInputElement>(null)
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
        body: JSON.stringify({ token, text: value }),
      })
      if (!res.ok) throw new Error('answer')
      const { result } = (await res.json()) as { result: Result }
      setMessage(MESSAGES[result])
      if (timer.current) clearTimeout(timer.current)
      if (result === 'wrong') {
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
      <input
        ref={inputRef}
        value={text}
        onChange={(e) => setText(e.target.value)}
        autoFocus
        autoComplete="off"
        autoCorrect="off"
        autoCapitalize="words"
        enterKeyHint="send"
        placeholder="Ta réponse"
        className="w-full rounded-2xl border-2 border-[#B8864B] bg-[#2a3d4a] px-5 py-4 text-xl text-white placeholder:text-white/40 focus:outline-none"
      />
      <button
        type="submit"
        onPointerDown={(e) => e.preventDefault()}
        disabled={sending || !text.trim()}
        className="w-full rounded-2xl bg-[#B8864B] px-5 py-4 text-xl font-bold text-[#1F2F3A] disabled:opacity-50"
      >
        Envoyer
      </button>
      <p role="status" className="min-h-8 text-center text-xl font-semibold text-[#B8864B]">{message}</p>
    </form>
  )
}
