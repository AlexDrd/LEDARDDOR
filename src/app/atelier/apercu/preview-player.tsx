'use client'

import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react'
import { TvScene } from '@/app/ecran/[code]/screen'
import { syncServerClock } from '@/client/clock'
import { fitTvViewport } from '@/client/presentation'
import { PREVIEW_DRAFT_KEY, parsePreviewDraft, simulationButtons, type PreviewDraft } from '@/client/preview-controls'
import type { PreviewAction, PreviewResult } from '@/server/preview'

function subscribeStorage(cb: () => void) {
  window.addEventListener('storage', cb)
  return () => window.removeEventListener('storage', cb)
}
const readDraft = () => localStorage.getItem(PREVIEW_DRAFT_KEY)

const chip = 'rounded-lg bg-white/10 px-3 py-1.5 text-sm hover:bg-white/20 disabled:opacity-40'
// Bouton principal : classes à part (deux fonds dans la même classe, c'est le premier défini qui gagne).
const primary = 'rounded-lg bg-gold px-4 py-1.5 text-sm font-bold text-velvet hover:bg-gold-light'

/**
 * Aperçu télé : l'écran exact de la soirée pour une seule question, rejoué par le serveur à chaque action
 * (suivant, précédent, réponses simulées). Barre de commande discrète en bas ; clavier : → ← Retour S R H.
 */
export function PreviewPlayer({ question }: { question?: PreviewDraft }) {
  // Brouillon de l'éditeur (autre onglet) : relu s'il change pendant que l'aperçu est ouvert.
  const raw = useSyncExternalStore(subscribeStorage, readDraft, () => null)
  const draft = useMemo(() => question ?? parsePreviewDraft(raw), [question, raw])
  const [actions, setActions] = useState<PreviewAction[]>([])
  const [teams, setTeams] = useState(2)
  const [result, setResult] = useState<PreviewResult | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [bar, setBar] = useState(true)
  const cache = useRef(new Map<string, PreviewResult>())

  useEffect(() => fitTvViewport(), [])

  // Nouveau brouillon : on repart du début.
  const draftKey = draft ? JSON.stringify(draft) : null
  const [seenDraft, setSeenDraft] = useState(draftKey)
  if (draftKey !== seenDraft) {
    setSeenDraft(draftKey)
    setActions([])
  }

  useEffect(() => {
    if (!draft) return
    const body = JSON.stringify({ format: draft.format, content: draft.content, points: draft.points, teams, actions })
    const known = cache.current.get(body)
    const ctrl = new AbortController()
    const show = (r: PreviewResult) => {
      // Dernière action sans effet (fin de la question, rien à juger…) : on l'oublie.
      if (r.ignored > 0) {
        setActions((a) => a.slice(0, -1))
        setNotice('Rien à faire ici')
        return
      }
      syncServerClock(r.snapshot.serverNow)
      setResult(r)
      setError(null)
    }
    if (known) {
      show(known)
      return
    }
    fetch('/api/host/apercu', { method: 'POST', headers: { 'content-type': 'application/json' }, body, signal: ctrl.signal })
      .then(async (res) => {
        const data = await res.json()
        if (!res.ok) throw new Error(typeof data?.error === 'string' ? data.error : `Erreur ${res.status}`)
        cache.current.set(body, data as PreviewResult)
        show(data as PreviewResult)
      })
      .catch((e: unknown) => {
        if (!ctrl.signal.aborted) setError(e instanceof Error ? e.message : String(e))
      })
    return () => ctrl.abort()
  }, [draft, teams, actions])

  useEffect(() => {
    if (!notice) return
    const id = setTimeout(() => setNotice(null), 1500)
    return () => clearTimeout(id)
  }, [notice])

  const act = useCallback((a: PreviewAction) => setActions((list) => [...list, a]), [])
  const undo = useCallback(() => setActions((list) => list.slice(0, -1)), [])
  const restart = useCallback(() => setActions([]), [])

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.ctrlKey || e.metaKey || e.altKey) return
      const k = e.key.toLowerCase()
      if (k === 'arrowright' || k === ' ' || k === 'pagedown') act({ type: 'next' })
      else if (k === 'arrowleft' || k === 'pageup') act({ type: 'prev' })
      else if (k === 'backspace') undo()
      else if (k === 's') act({ type: 'scores' })
      else if (k === 'r') restart()
      else if (k === 'h') setBar((b) => !b)
      else return
      e.preventDefault()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [act, undo, restart])

  if (!draft) {
    return (
      <main className="flex min-h-dvh flex-col items-center justify-center gap-4 bg-velvet p-8 text-center text-cream">
        <p className="text-3xl">Aucune question à tester.</p>
        <p className="text-cream/70">Ouvre une question dans l&apos;atelier et clique sur « Tester à l&apos;écran ».</p>
      </main>
    )
  }

  const cur = result?.snapshot.current
  const where = !result ? 'Chargement…'
    : !cur ? 'Fin'
    : cur.kind === 'intro' ? `Annonce du jeu (${result.position}/${result.total})`
    : `Étape ${cur.step + 1}/${cur.steps} (${result.position}/${result.total})`
  const sims = result ? simulationButtons(result) : []

  return (
    <div className="relative">
      {result ? <TvScene snapshot={result.snapshot} /> : <main className="flex h-dvh items-center justify-center bg-velvet text-3xl text-cream">Chargement…</main>}
      {bar ? (
        <div className="fixed inset-x-2 bottom-2 z-50 flex flex-col gap-2 rounded-2xl bg-black/75 p-3 text-cream shadow-2xl backdrop-blur">
          {error ? <p role="alert" className="rounded-lg bg-red-500/30 px-3 py-1.5 text-sm text-red-100">{error}</p> : null}
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-lg bg-gold px-2 py-1 text-xs font-bold text-velvet">APERÇU</span>
            <button type="button" className={chip} onClick={() => act({ type: 'prev' })} title="Flèche gauche">← Précédent</button>
            <button type="button" className={primary} onClick={() => act({ type: 'next' })} title="Flèche droite ou Espace">Suivant →</button>
            <span className="px-2 text-sm text-cream/80">{where}</span>
            {notice ? <span className="text-sm text-gold-light">{notice}</span> : null}
            <span className="ml-auto flex flex-wrap items-center gap-2">
              <button type="button" className={chip} onClick={undo} disabled={actions.length === 0} title="Retour arrière">Annuler</button>
              <button type="button" className={chip} onClick={() => act({ type: 'scores' })} title="S">Scores</button>
              <button type="button" className={chip} onClick={restart} title="R">Recommencer</button>
              <span className="flex items-center gap-1 text-sm text-cream/70">Équipes
                {[2, 3, 4].map((n) => (
                  <button key={n} type="button" aria-pressed={teams === n} onClick={() => setTeams(n)}
                    className={`rounded-md px-2 py-1 ${teams === n ? 'bg-gold font-bold text-velvet' : 'bg-white/10'}`}>{n}</button>
                ))}
              </span>
              <button type="button" className={chip} onClick={() => setBar(false)} title="H">Masquer</button>
            </span>
          </div>
          {result && sims.length === 0 && cur?.kind === 'question' && cur.step + 1 < cur.steps ? (
            <p className="text-xs text-cream/50">Rien à simuler à cette étape : « Suivant → » pour continuer.</p>
          ) : null}
          {sims.length > 0 ? (
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs uppercase tracking-widest text-cream/50">Simuler</span>
              {result?.duel?.prompt && result.can.duel ? (
                <span className="rounded-lg bg-gold/20 px-2 py-1 text-sm">
                  {result.duel.kind === 'list' ? 'À épeler' : 'En jeu'} : <b className="text-gold-light">{result.duel.prompt}</b>
                </span>
              ) : null}
              {sims.map((b) => (
                <button key={`${b.label}-${JSON.stringify(b.action)}`} type="button" className={chip} onClick={() => act(b.action)}>{b.label}</button>
              ))}
            </div>
          ) : null}
          {result?.host && (result.host.answer || result.host.notes) ? (
            <p className="truncate text-sm text-cream/70" title={[result.host.answer, result.host.notes].filter(Boolean).join(' — ')}>
              {result.host.answer ? <>Réponse : <span className="text-gold-light">{result.host.answer}</span></> : null}
              {result.host.notes ? <span className="ml-3 text-cream/50">{result.host.notes}</span> : null}
            </p>
          ) : null}
        </div>
      ) : (
        <button type="button" onClick={() => setBar(true)} title="H"
          className="fixed bottom-2 right-2 z-50 rounded-full bg-black/60 px-3 py-2 text-sm text-cream/80">Commandes</button>
      )}
    </div>
  )
}
