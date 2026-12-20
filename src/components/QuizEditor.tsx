'use client'

import { PROGRAMME_LABEL, isProgramme } from '@/formats/intros'
import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'
import { setQuizItems } from '@/app/atelier/actions'
import { requestDraw } from '@/client/generate'
import { clearQuizDraft, saveQuizDraft, takeQuizDraft } from '@/client/quiz-draft'
import { useLeaveGuard } from '@/client/use-leave-guard'
import { FORMATS, themeFormats } from '@/formats/registry'
import type { ItemKind } from '@/engine/types'
import type { FormatId } from '@/formats/types'
import { btn, field } from './AtelierShell'
import { moveBlock, quizBlocks, type QuizBlock } from './quiz-blocks'

/** `usedIn` : titres des autres quiz qui contiennent déjà la question (vide = jamais utilisée ailleurs). */
export interface QuestionChoice { id: string; theme: string; label: string; format: FormatId; points?: number; usedIn: string[] }
type Item = { kind: ItemKind; questionId?: string; label?: string }

/** Boutons « Piocher » : un tableau entier pour les jeux en tableau, une question pour les autres. */
const DRAW_BUTTONS: { format: FormatId; count: number; label: string }[] = [
  { format: 'drapeaux', count: 6, label: '+ 6 drapeaux' },
  { format: 'raciste', count: 3, label: '+ 3 têtes (Le jeu du raciste)' },
  { format: 'juste-prix', count: 1, label: '+ 1 Juste Prix' },
  { format: 'classement', count: 1, label: '+ 1 RANK MOI ÇA' },
  { format: 'comparaison', count: 1, label: '+ 1 LA TAILLE, ÇA COMPTE ?' },
  { format: 'duel', count: 1, label: '+ 1 Duel' },
  { format: 'swap-face', count: 1, label: '+ 1 Swap Face' },
  { format: 'crossfit', count: 1, label: '+ 1 CrossFit ou gang bang' },
]
/** Nom des cases d'un tableau (singulier, pluriel). */
const BOARD_NOUN: Partial<Record<FormatId, [string, string]>> = { drapeaux: ['drapeau', 'drapeaux'], raciste: ['tête', 'têtes'] }
const small = 'min-h-10 rounded-xl bg-white/10 px-3 text-sm disabled:opacity-30'

export function QuizEditor({ quizId, initialItems, choices, themes, added }: {
  quizId: string
  initialItems: Item[]
  choices: QuestionChoice[]
  themes: { id: string; name: string }[]
  /** Question créée depuis ce quiz, à ajouter à la fin au retour. */
  added?: string
}) {
  const router = useRouter()
  const [items, setItems] = useState<Item[]>(initialItems)
  // Dernière version enregistrée : quitter par un lien avec des différences demande confirmation.
  const [saved, setSaved] = useState<Item[]>(initialItems)
  const dirty = JSON.stringify(items) !== JSON.stringify(saved)
  useLeaveGuard(dirty)
  const [newTheme, setNewTheme] = useState(themes[0]?.id ?? '')
  const [newFormat, setNewFormat] = useState<FormatId>(FORMATS[0].id)
  // Thème au nom d'un jeu (« Drapeaux ») ou « SURPRISE DU CHEF » : seuls ces jeux-là s'y créent.
  const creatable = themeFormats(themes.find((t) => t.id === newTheme)?.name ?? '') ?? FORMATS
  const createFormat = creatable.some((f) => f.id === newFormat) ? newFormat : creatable[0].id
  const [pick, setPick] = useState('')
  const [showUsed, setShowUsed] = useState(false)
  const [title, setTitle] = useState('')
  const [status, setStatus] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  // Questions piochées ou créées ici : absentes de `choices`, venu du serveur au chargement.
  const [created, setCreated] = useState<QuestionChoice[]>([])
  const [drawTheme, setDrawTheme] = useState('')
  const [drawing, setDrawing] = useState<string | null>(null)
  const [drawMessage, setDrawMessage] = useState<string | null>(null)
  /** Ligne du quiz dont on choisit la question à la main (« Choisir »). */
  const [choosing, setChoosing] = useState<number | null>(null)

  const all = [...choices, ...created.filter((c) => !choices.some((x) => x.id === c.id))]
  const byId = new Map(all.map((c) => [c.id, c]))
  // Proposées : pas déjà dans ce quiz, et par défaut jamais utilisées dans un autre.
  const inQuiz = new Set(items.flatMap((it) => (it.questionId ? [it.questionId] : [])))
  const available = (c: QuestionChoice) => !inQuiz.has(c.id) && (showUsed || c.usedIn.length === 0)
  const offered = all.filter(available)
  const hiddenUsed = all.filter((c) => !inQuiz.has(c.id) && c.usedIn.length > 0).length
  const picked = offered.some((c) => c.id === pick) ? pick : (offered[0]?.id ?? '')

  // Retour de « Modifier » une question : on reprend le quiz tel qu'il était (même non enregistré).
  // L'effet rejoue aussi quand la page, restée montée en arrière-plan, redevient visible.
  // Avec `added` (question créée depuis ici), elle est ajoutée à la fin, une seule fois, et l'adresse est nettoyée.
  useEffect(() => {
    const draft = takeQuizDraft(sessionStorage, quizId)
    if (!draft && !added) return
    const base = draft ?? null
    // eslint-disable-next-line react-hooks/set-state-in-effect -- état repris d'un stockage externe au retour sur la page
    setItems((xs) => {
      const next = base ?? xs
      return added && !next.some((it) => it.questionId === added) ? [...next, { kind: 'question', questionId: added }] : next
    })
    setStatus(added ? 'Nouvelle question ajoutée à la fin : pense à enregistrer le quiz.'
      : 'Tes modifications non enregistrées ont été reprises : pense à enregistrer le quiz.')
    if (added) router.replace(`/atelier/quiz/${quizId}`, { scroll: false })
  }, [quizId, added, router])

  /** « Créer » : garde le quiz en cours puis ouvre une nouvelle question ; elle s'ajoute au quiz au retour. */
  function createQuestion() {
    if (!newTheme) return
    saveQuizDraft(sessionStorage, quizId, items)
    const retour = encodeURIComponent(`/atelier/quiz/${quizId}`)
    router.push(`/atelier/questions/new?theme=${newTheme}&format=${createFormat}&retour=${retour}`)
  }

  /** « Modifier » : garde le quiz en cours (non enregistré compris) puis ouvre la question ; on revient ici après. */
  function editQuestion(questionId: string) {
    saveQuizDraft(sessionStorage, quizId, items)
    router.push(`/atelier/questions/${questionId}?retour=${encodeURIComponent(`/atelier/quiz/${quizId}`)}`)
  }

  const edit = (next: Item[]) => { setItems(next); setStatus(null) }

  /**
   * Pioche au hasard (jamais utilisées ailleurs) ; `format: 'any'` : un jeu tiré au sort (6 drapeaux ou 3 têtes s'il tombe dessus).
   * `at` : remplace la question de cette ligne au lieu d'ajouter à la fin (un drapeau par un drapeau du même niveau).
   * `range` : remplace tout un tableau (indices inclus) par un nouveau tirage.
   */
  async function draw(format: FormatId | 'any', count: number, at?: number, range?: [number, number]) {
    setDrawing(range ? `board:${range[0]}` : at === undefined ? format : `row:${at}`)
    setDrawMessage(null)
    const like = at !== undefined ? items[at]?.questionId : undefined
    try {
      const { choices: drawn, missing } = await requestDraw({
        format, count, quizId, exclude: [...inQuiz], ...(drawTheme ? { themeId: drawTheme } : {}), ...(like ? { like } : {}),
      })
      setCreated((xs) => [...xs, ...drawn.filter((d) => !byId.has(d.id))])
      // Mise à jour fonctionnelle : ce que l'animateur a modifié pendant le tirage est conservé.
      if (range && drawn.length > 0) {
        const fresh = drawn.map((d) => ({ kind: 'question' as const, questionId: d.id }))
        setItems((xs) => [...xs.slice(0, range[0]), ...fresh, ...xs.slice(range[1] + 1)])
      } else if (at !== undefined && drawn[0]) {
        setItems((xs) => xs.map((x, k) => (k === at ? { kind: 'question', questionId: drawn[0].id } : x)))
      } else {
        setItems((xs) => [...xs, ...drawn.map((d) => ({ kind: 'question' as const, questionId: d.id }))])
      }
      setStatus(null)
      if (drawn.length === 0) {
        setDrawMessage(format === 'any' ? 'Plus aucune question inédite dans ce thème : remplis la réserve depuis la page d’un thème.'
          : 'Plus aucune question inédite de ce jeu : remplis la réserve depuis la page d’un thème.')
      }
      else if (missing > 0) setDrawMessage(`Seulement ${drawn.length} question${drawn.length > 1 ? 's' : ''} inédite${drawn.length > 1 ? 's' : ''} : remplis la réserve depuis la page d’un thème.`)
    } catch (e) {
      setDrawMessage(e instanceof Error ? e.message : 'Pioche impossible, réessaie.')
    } finally {
      setDrawing(null)
    }
  }

  async function save() {
    setBusy(true)
    setStatus(null)
    try {
      await setQuizItems(quizId, items)
      clearQuizDraft(sessionStorage, quizId)
      setSaved(items)
      setStatus('Quiz enregistré.')
    } catch {
      setStatus('Enregistrement impossible, réessayez.')
    } finally {
      setBusy(false)
    }
  }

  const describe = (it: Item) =>
    it.kind === 'question' ? (byId.get(it.questionId ?? '')?.label ?? 'Question supprimée')
      : it.kind === 'scores' ? 'Pause Scores' : isProgramme(it.label) ? '📜 Au programme : présentation des jeux du quiz, un par un' : `Titre : ${it.label ?? ''}`
  const usedNote = (c: QuestionChoice) => (c.usedIn.length ? ` (déjà dans : ${c.usedIn.join(', ')})` : '')
  /** Dans un tableau : le libellé sans le nom du jeu (« Irlande » plutôt que « Drapeaux : Irlande »). */
  const shortLabel = (it: Item) => describe(it).replace(/^[^:]+ : /, '')
  const blocks: QuizBlock[] = quizBlocks(items.map((it) => (it.questionId ? (byId.get(it.questionId)?.format ?? null) : null)))
  const moveAt = (b: number, d: -1 | 1) => { setChoosing(null); edit(moveBlock(items, blocks, b, d)) }
  const removeRange = (start: number, end: number) => { setChoosing(null); edit(items.filter((_, k) => k < start || k > end)) }

  /** ↻, Choisir, Modifier : pour une ligne qui est une question. */
  function questionTools(i: number) {
    const current = items[i]?.questionId ? byId.get(items[i].questionId!) : undefined
    if (!current) return null
    return (
      <>
        <button type="button" title="Une autre question du même jeu, au hasard" disabled={drawing !== null}
          onClick={() => void draw(current.format, 1, i)} className={small}>
          {drawing === `row:${i}` ? '…' : '↻'}
        </button>
        <button type="button" aria-expanded={choosing === i} onClick={() => setChoosing(choosing === i ? null : i)} className={small}>Choisir</button>
        <button type="button" title="Modifier cette question (le quiz en cours est gardé)" onClick={() => editQuestion(current.id)} className={small}>✎ Modifier</button>
      </>
    )
  }

  /** Liste « Remplacer par… » ouverte par « Choisir ». */
  function chooser(i: number) {
    const current = items[i]?.questionId ? byId.get(items[i].questionId!) : undefined
    if (!current || choosing !== i) return null
    return (
      <select aria-label="Remplacer par" value="" className={field}
        onChange={(e) => {
          const id = e.target.value
          if (!id) return
          edit(items.map((x, k) => (k === i ? { kind: 'question', questionId: id } : x)))
          setChoosing(null)
        }}>
        <option value="">Remplacer par… ({current.format === 'drapeaux' ? 'un autre drapeau' : 'une autre question du même jeu'})</option>
        {all.filter((c) => c.format === current.format && available(c)).map((c) => (
          <option key={c.id} value={c.id}>{c.theme} — {c.label}{usedNote(c)}</option>
        ))}
      </select>
    )
  }

  return (
    <div className="flex flex-col gap-5">
      <ol className="flex flex-col gap-2">
        {blocks.map((block, b) => {
          const arrows = (
            <>
              <button type="button" aria-label="Monter" disabled={b === 0} onClick={() => moveAt(b, -1)} className="min-h-10 min-w-10 rounded-xl bg-white/10 disabled:opacity-30">↑</button>
              <button type="button" aria-label="Descendre" disabled={b === blocks.length - 1} onClick={() => moveAt(b, 1)} className="min-h-10 min-w-10 rounded-xl bg-white/10 disabled:opacity-30">↓</button>
            </>
          )
          if (block.kind === 'single') {
            const i = block.index
            const it = items[i]
            return (
              <li key={`s${i}`} className="flex flex-col gap-2 rounded-2xl bg-white/10 px-4 py-3">
                <div className="flex items-center gap-2">
                  <span className="w-8 shrink-0 text-gold">{b + 1}.</span>
                  <span className="min-w-0 flex-1">{describe(it)}</span>
                  {questionTools(i)}
                  {arrows}
                  <button type="button" aria-label="Retirer" onClick={() => removeRange(i, i)} className="min-h-10 min-w-10 rounded-xl bg-red-500/30">✕</button>
                </div>
                {chooser(i)}
              </li>
            )
          }
          const n = block.end - block.start + 1
          const noun = BOARD_NOUN[block.format] ?? ['question', 'questions']
          const total = items.slice(block.start, block.end + 1).reduce((sum, it) => sum + (byId.get(it.questionId ?? '')?.points ?? 0), 0)
          return (
            <li key={`b${block.start}`} className="flex flex-col gap-2 rounded-2xl border border-gold/40 bg-white/10 px-4 py-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="w-8 shrink-0 text-gold">{b + 1}.</span>
                <span className="min-w-0 flex-1">
                  <span className="font-bold">Tableau de {n} {n > 1 ? noun[1] : noun[0]}</span>
                  <span className="ml-2 text-sm text-cream/60">un seul écran, {total} point{total > 1 ? 's' : ''} en tout</span>
                </span>
                <button type="button" title="Remplacer tout le tableau par un nouveau tirage" disabled={drawing !== null}
                  onClick={() => void draw(block.format, n, undefined, [block.start, block.end])} className={small}>
                  {drawing === `board:${block.start}` ? '…' : '↻ Tout repiocher'}
                </button>
                {arrows}
                <button type="button" aria-label="Retirer le tableau" onClick={() => removeRange(block.start, block.end)} className="min-h-10 min-w-10 rounded-xl bg-red-500/30">✕</button>
              </div>
              <ol className="flex flex-col gap-1 pl-10">
                {items.slice(block.start, block.end + 1).map((it, k) => {
                  const i = block.start + k
                  const points = byId.get(it.questionId ?? '')?.points
                  return (
                    <li key={`q${i}`} className="flex flex-col gap-1">
                      <div className="flex items-center gap-2 rounded-xl bg-black/20 px-3 py-1">
                        <span className="w-6 shrink-0 text-sm text-cream/50">{k + 1}</span>
                        <span className="min-w-0 flex-1 truncate">{shortLabel(it)}</span>
                        {points !== undefined ? (
                          <span className={`shrink-0 rounded-full px-2 py-0.5 text-xs ${points > 1 ? 'bg-gold font-bold text-velvet' : 'bg-white/10 text-cream/70'}`}>
                            {points} pt{points > 1 ? 's' : ''}
                          </span>
                        ) : null}
                        {questionTools(i)}
                        <button type="button" aria-label="Retirer" onClick={() => removeRange(i, i)} className="min-h-10 min-w-10 rounded-xl bg-red-500/20">✕</button>
                      </div>
                      {chooser(i)}
                    </li>
                  )
                })}
              </ol>
            </li>
          )
        })}
        {items.length === 0 ? <li className="text-cream/70">Quiz vide : piochez ou ajoutez des éléments ci-dessous.</li> : null}
      </ol>

      <section className="flex flex-col gap-3 rounded-2xl border border-gold/40 bg-black/25 p-4" aria-label="Piocher">
        <p className="text-sm tracking-[0.3em] text-gold-light">✨ PIOCHER AU HASARD</p>
        <label className="flex flex-col gap-1">Dans
          <select value={drawTheme} onChange={(e) => setDrawTheme(e.target.value)} className={field}>
            <option value="">Tous les thèmes</option>
            {themes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
          </select>
        </label>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={drawing !== null} onClick={() => void draw('any', 1)}
            title="Un jeu tiré au sort parmi ceux qui ont encore des questions inédites : 6 drapeaux ou 3 têtes s’il tombe dessus"
            className={`${btn} disabled:opacity-50`}>
            {drawing === 'any' ? 'Pioche…' : '🎲 + 1 au hasard'}
          </button>
          {DRAW_BUTTONS.map((b) => (
            <button key={b.format} type="button" disabled={drawing !== null} onClick={() => void draw(b.format, b.count)} className={`${btn} disabled:opacity-50`}>
              {drawing === b.format ? 'Pioche…' : b.label}
            </button>
          ))}
        </div>
        <p className="text-xs text-cream/60">
          Questions jamais utilisées dans un autre quiz. S&apos;il manque des drapeaux ou des têtes, ils sont créés à la volée.
          Les 6 drapeaux forment un seul tableau à l&apos;écran, du plus facile au plus dur : Europe, Amériques, Asie, Afrique, puis petites îles
          (1 point par drapeau, 2 pour les très difficiles).
          Sur chaque question : ↻ pour une autre au hasard, « Choisir » pour en mettre une précise. Pensez à enregistrer le quiz.
        </p>
        {drawMessage ? <p role="status" className="text-sm text-gold-light">{drawMessage}</p> : null}
      </section>

      <section className="flex flex-col gap-3 rounded-2xl bg-white/5 p-4" aria-label="Créer une question">
        <p className="text-sm tracking-[0.3em] text-gold-light">✎ CRÉER UNE QUESTION</p>
        <div className="flex flex-wrap gap-2">
          <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm">Thème (où elle sera rangée)
            <select value={newTheme} onChange={(e) => setNewTheme(e.target.value)} className={field}>
              {themes.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
            </select>
          </label>
          <label className="flex min-w-0 flex-1 flex-col gap-1 text-sm">Jeu
            <select value={createFormat} disabled={creatable.length === 1} onChange={(e) => setNewFormat(e.target.value as FormatId)} className={field}>
              {creatable.map((f) => <option key={f.id} value={f.id}>{f.label}</option>)}
            </select>
          </label>
        </div>
        <button type="button" disabled={!newTheme} onClick={createQuestion} className={`${btn} self-start`}>Créer la question</button>
        <p className="text-xs text-cream/60">
          {themes.length === 0 ? 'Crée d’abord un thème dans l’atelier. ' : ''}
          Le quiz en cours est gardé ; une fois la question enregistrée, tu reviens ici et elle s&apos;ajoute à la fin.
        </p>
      </section>

      <div className="flex flex-col gap-3 rounded-2xl bg-white/5 p-4">
        <div className="flex gap-2">
          <select aria-label="Question" value={picked} onChange={(e) => setPick(e.target.value)} className={`${field} min-w-0 flex-1`}>
            {offered.map((c) => <option key={c.id} value={c.id}>{c.theme} — {c.label}{usedNote(c)}</option>)}
            {offered.length === 0 ? <option value="">{showUsed ? 'Aucune question à ajouter' : 'Plus de question jamais utilisée'}</option> : null}
          </select>
          <button type="button" disabled={!picked} onClick={() => edit([...items, { kind: 'question', questionId: picked }])} className={btn}>Ajouter la question</button>
        </div>
        <label className="flex items-center gap-2 text-sm text-cream/80">
          <input type="checkbox" checked={showUsed} onChange={(e) => setShowUsed(e.target.checked)} className="h-5 w-5 accent-gold" />
          Proposer aussi les questions déjà utilisées dans un autre quiz{hiddenUsed && !showUsed ? ` (${hiddenUsed} masquée${hiddenUsed > 1 ? 's' : ''})` : ''}
        </label>
        <div className="flex gap-2">
          <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Texte du titre" aria-label="Texte du titre" className={`${field} flex-1`} />
          <button type="button" disabled={!title.trim()} onClick={() => { edit([...items, { kind: 'title', label: title.trim() }]); setTitle('') }} className={btn}>Ajouter un titre</button>
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" onClick={() => edit([...items, { kind: 'scores', label: 'Scores' }])} className={btn}>Ajouter une pause Scores</button>
          {items.some((it) => it.kind === 'title' && isProgramme(it.label)) ? null : (
            // Après le titre d'ouverture s'il y en a un, sinon tout au début.
            <button type="button" title="Présente les jeux du quiz un par un, puis la roue" className={btn}
              onClick={() => { const at = items[0]?.kind === 'title' ? 1 : 0; edit([...items.slice(0, at), { kind: 'title', label: PROGRAMME_LABEL }, ...items.slice(at)]) }}>
              Ajouter « Au programme »
            </button>
          )}
        </div>
      </div>

      <div className="flex items-center gap-4">
        <button type="button" onClick={save} disabled={busy} className={btn}>Enregistrer</button>
        {dirty && !status ? <p className="text-sm text-amber-200">Modifications non enregistrées</p> : null}
        {status ? <p role="status">{status}</p> : null}
      </div>
    </div>
  )
}
