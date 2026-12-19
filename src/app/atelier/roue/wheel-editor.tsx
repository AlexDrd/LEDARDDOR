'use client'

import { useCallback, useEffect, useRef, useState, useSyncExternalStore, type ReactNode } from 'react'
import { ambianceUrl } from '@/client/ambiance'
import { unlockAudio } from '@/client/audio'
import { WHEEL_DRAFT_KEY, WHEEL_PREVIEW_KEY, readLocal, writeLocal, type WheelPreviewState } from '@/client/wheel-draft'
import { btn, field } from '@/components/AtelierShell'
import { SweatyMonkey } from '@/components/theme/SweatyMonkey'
import { wheelDiskSlot, wheelSlot, wheelSoundSlot, type AmbianceSlot, type AmbianceVersions } from '@/lib/ambiance'
import { DEFAULT_WHEEL, KEEP_TEXT, WHEEL_TEXT_FIELDS, keepOf, wheelColor, wheelSegments, type WheelCase, type WheelConfig, type WheelEffect, type WheelTone } from '@/lib/wheel'
import { WHEEL_LIMITS as L, checkWheelConfig } from '@/lib/wheel-config'
import { PictureCard, SoundCard, card, checkResponse, message, soft } from '../ambiance/cards'

const plural = (n: number, word: string) => `${n} ${word}${n > 1 ? 's' : ''}`
const small = 'flex size-11 shrink-0 items-center justify-center rounded-xl border border-gold/40 text-lg font-bold text-gold-light disabled:opacity-30 active:bg-white/10'

/** Les effets, dits comme l'organisateur les pense ; gains et pertes sont le même effet, au signe près. */
const EFFECTS = [
  { id: 'gain', label: 'Fait gagner des points' },
  { id: 'loss', label: 'Fait perdre des points' },
  { id: 'steal', label: 'Vole des points à l’équipe en tête' },
  { id: 'respin', label: 'On relance la roue' },
  { id: 'double', label: 'Double les points de l’équipe au prochain jeu' },
  { id: 'vie', label: 'Une vie de plus au prochain duel' },
  { id: 'vie-perdue', label: 'Une vie de moins au prochain duel' },
  { id: 'note', label: 'Rien d’automatique (l’animateur s’en occupe)' },
] as const
type EffectId = (typeof EFFECTS)[number]['id']
const effectId = ({ id, effect: e }: WheelCase): EffectId => (e.kind === 'points' ? (e.points < 0 ? 'loss' : 'gain') : (keepOf(id, e) ?? e.kind))
const effectPoints = (e: WheelEffect): number => ('points' in e ? Math.abs(e.points) : 1)
function makeEffect(id: EffectId, points: number): WheelEffect {
  if (id === 'gain') return { kind: 'points', points }
  if (id === 'loss') return { kind: 'points', points: -points }
  if (id === 'steal') return { kind: 'steal', points }
  if (id === 'respin') return { kind: 'respin' }
  return { kind: 'note', keep: id === 'note' ? null : id }
}
function effectSummary({ id, effect: e }: WheelCase): string {
  const keep = keepOf(id, e)
  if (keep) return `${KEEP_TEXT[keep].what.toLowerCase()} ${KEEP_TEXT[keep].when}`
  if (e.kind === 'points') return `${e.points > 0 ? '+' : '−'}${plural(Math.abs(e.points), 'point')}`
  if (e.kind === 'steal') return `vole ${plural(e.points, 'point')}`
  return e.kind === 'respin' ? 'relance' : 'rien d’automatique'
}

const TONES: { id: WheelTone; label: string; on: string }[] = [
  { id: 'bonus', label: 'Bonus', on: 'bg-emerald-300 text-velvet' },
  { id: 'neutral', label: 'Neutre', on: 'bg-cream text-velvet' },
  { id: 'malus', label: 'Malus', on: 'bg-red-400 text-velvet' },
]

const noop = () => () => {}

/**
 * Tout ce qui se règle sur la roue : cases (nom, photo, son, points, couleur, ordre), textes, nombre de tours…
 * Les photos et les sons partent tout de suite ; le reste à l'appui sur « Enregistrer ».
 */
export function WheelEditor({ initial, versions: initialVersions }: { initial: WheelConfig; versions: AmbianceVersions }) {
  const [config, setConfig] = useState(initial)
  const [saved, setSaved] = useState(() => JSON.stringify(initial))
  const [versions, setVersions] = useState(initialVersions)
  const [open, setOpen] = useState<string | null>(null)
  const [preview, setPreview] = useState<Pick<WheelPreviewState, 'view' | 'media' | 'run' | 'replay'>>({ view: 'tv', media: 0 })
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<{ text: string; bad: boolean } | null>(null)
  const dirty = JSON.stringify(config) !== saved
  const top = useRef<HTMLDivElement>(null)

  // Le cadre d'essai suit chaque changement.
  useEffect(() => { writeLocal(WHEEL_PREVIEW_KEY, JSON.stringify({ config, ...preview } satisfies WheelPreviewState)) }, [config, preview])
  // Onglet fermé avec des changements : le navigateur demande confirmation.
  useEffect(() => {
    if (!dirty) return
    const warn = (e: BeforeUnloadEvent) => e.preventDefault()
    window.addEventListener('beforeunload', warn)
    return () => window.removeEventListener('beforeunload', warn)
  }, [dirty])

  // Changements laissés en plan la dernière fois : proposés tant que rien n'a été touché.
  const stored = useSyncExternalStore(noop, () => readLocal(WHEEL_DRAFT_KEY), () => null)
  const [forgotten, setForgotten] = useState(false)
  const draft = !dirty && !forgotten && stored !== null && stored !== saved ? stored : null

  const change = useCallback((next: WheelConfig) => {
    setConfig(next)
    setNote(null)
    const json = JSON.stringify(next)
    writeLocal(WHEEL_DRAFT_KEY, json === saved ? null : json)
  }, [saved])
  const patchCase = (id: string, patch: Partial<WheelCase>) => change({ ...config, cases: config.cases.map((c) => (c.id === id ? { ...c, ...patch } : c)) })
  const onMedia = (slot: AmbianceSlot) => (version?: number) => {
    setVersions((v) => ({ ...v, [slot]: version }))
    setPreview((p) => ({ ...p, media: p.media + 1 }))
  }

  function move(i: number, by: -1 | 1) {
    const cases = [...config.cases]
    ;[cases[i], cases[i + by]] = [cases[i + by], cases[i]]
    change({ ...config, cases })
  }
  function add() {
    const id = `c${Date.now().toString(36)}`
    change({ ...config, cases: [...config.cases, { id, label: 'Nouvelle case', emoji: '🎁', detail: '', tone: 'bonus', effect: { kind: 'note' }, count: 1 }] })
    setOpen(id)
  }
  function remove(c: WheelCase) {
    if (!window.confirm(`Supprimer la case « ${c.label} » ? Ses photos et son son seront effacés quand tu enregistreras.`)) return
    change({ ...config, cases: config.cases.filter((x) => x.id !== c.id) })
  }
  /** Fait tourner la roue d'essai, sur une case précise ou au hasard. */
  function tryOut(id?: string) {
    const check = checkWheelConfig(config)
    if (!check.ok) return setNote({ text: check.error, bad: true })
    unlockAudio()
    setPreview((p) => ({ ...p, run: { n: (Date.now() % 1_000_000) + 1, ...(id ? { case: id } : {}) } }))
    if (id) top.current?.scrollIntoView({ behavior: 'smooth', block: 'start' })
  }

  async function save() {
    const check = checkWheelConfig(config)
    if (!check.ok) return setNote({ text: check.error, bad: true })
    setBusy(true)
    setNote(null)
    try {
      await checkResponse(await fetch('/api/host/roue', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(check.config) }))
      setConfig(check.config)
      setSaved(JSON.stringify(check.config))
      writeLocal(WHEEL_DRAFT_KEY, null)
      setNote({ text: 'Enregistré ! En partie, c’est pris en compte dès la prochaine roue affichée.', bad: false })
    } catch (e) {
      setNote({ text: message(e), bad: true })
    } finally {
      setBusy(false)
    }
  }

  const total = wheelSegments(config).length
  return (
    <div className="flex flex-col gap-4 pb-28">
      {draft ? (
        <div className={`${card} border-gold`}>
          <p className="font-bold">Tu avais des changements pas enregistrés sur cet appareil.</p>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={btn} onClick={() => { const c = checkDraft(draft); if (c) change(c); else { writeLocal(WHEEL_DRAFT_KEY, null); setForgotten(true) } }}>Les reprendre</button>
            <button type="button" className={soft} onClick={() => { writeLocal(WHEEL_DRAFT_KEY, null); setForgotten(true) }}>Les oublier</button>
          </div>
        </div>
      ) : null}

      <div ref={top} className="flex scroll-mt-4 flex-col gap-3">
        <PreviewFrame view={preview.view} />
        <div className="flex flex-wrap gap-2">
          <button type="button" className={btn} onClick={() => tryOut()}>▶ Essayer la roue</button>
          {preview.run && preview.view === 'tv' ? (
            <button type="button" className={soft} onClick={() => setPreview((p) => ({ ...p, replay: (p.replay ?? 0) + 1 }))}>🔊 Rejouer le son</button>
          ) : null}
          {(['tv', 'phone'] as const).map((view) => (
            <button key={view} type="button" aria-pressed={preview.view === view} onClick={() => setPreview((p) => ({ ...p, view, run: undefined }))} className={`${soft} ${preview.view === view ? 'bg-gold/25' : ''}`}>
              {view === 'tv' ? '📺 Télé' : '📱 Téléphone'}
            </button>
          ))}
        </div>
      </div>

      <h2 className="mt-4 text-2xl font-bold text-gold">⚙️ Réglages</h2>
      <div className={card}>
        <TextField label="Titre" value={config.title} max={L.title} onChange={(title) => change({ ...config, title })} />
        <Stepper label="Tours par équipe et par partie" value={config.spins} min={1} max={L.spins} onChange={(spins) => change({ ...config, spins })} />
        <Stepper label="Durée de la rotation (secondes)" value={config.seconds} min={L.minSeconds} max={L.maxSeconds} onChange={(seconds) => change({ ...config, seconds })} />
        <Toggle label="Une case sortie quitte la roue" hint="Elle est rayée dans la liste, pour toute la partie." on={config.removeDrawn} onChange={(removeDrawn) => change({ ...config, removeDrawn })} />
        <Toggle label="Chacun son tour" hint="Qui a lancé la roue attend que tous ses coéquipiers l’aient lancée. L’animateur peut toujours la lancer à leur place." on={config.oneEach} onChange={(oneEach) => change({ ...config, oneEach })} />
        <Toggle label="🤫 Roue secrète" hint="La liste montre seulement le nom des cases. Ce qui se passe ne s’affiche que quand la case sort." on={config.secret !== false} onChange={(secret) => change({ ...config, secret })} />
      </div>

      <h2 className="mt-4 text-2xl font-bold text-gold">🎡 Les cases ({total} sur la roue)</h2>
      <p className="text-cream/80">Touche une case pour changer son nom, ses photos, son son, ses points… L’ordre est celui du disque, en partant du haut.</p>
      <ul className="flex flex-col gap-2">
        {config.cases.map((c, i) => {
          const thumb = versions[wheelDiskSlot(c.id)] === undefined ? wheelSlot(c.id) : wheelDiskSlot(c.id)
          const version = versions[thumb]
          const isOpen = open === c.id
          return (
            <li key={c.id} className={`flex flex-col gap-3 rounded-2xl border p-2 ${isOpen ? 'border-gold bg-white/10' : 'border-gold/30 bg-white/5'}`}>
              <div className="flex items-center gap-2">
                <button type="button" aria-expanded={isOpen} onClick={() => setOpen(isOpen ? null : c.id)} className="flex min-h-14 min-w-0 flex-1 items-center gap-3 rounded-xl px-1 text-left active:bg-white/10">
                  <span className="flex size-12 shrink-0 items-center justify-center text-3xl leading-none">
                    {version === undefined ? c.emoji : (
                      // eslint-disable-next-line @next/next/no-img-element
                      <img src={ambianceUrl(thumb, version)} alt="" className="size-12 rounded-full object-cover ring-2 ring-gold/70" />
                    )}
                  </span>
                  <span className="min-w-0">
                    <span className={`block break-words text-lg font-bold leading-tight ${c.tone === 'bonus' ? 'text-emerald-300' : c.tone === 'malus' ? 'text-red-300' : 'text-cream'}`}>{c.label || 'Sans nom'}{c.count > 1 ? ` ×${c.count}` : ''}</span>
                    <span className="block text-sm leading-snug text-cream/70">{effectSummary(c)} · {c.count} chance{c.count > 1 ? 's' : ''} sur {total} · {versions[wheelSoundSlot(c.id)] !== undefined ? '🔊 son' : <span className="text-cream/45">🔇 {c.effect.kind === 'points' && c.effect.points < 0 ? 'son « Points perdus »' : 'sans son'}</span>}</span>
                  </span>
                </button>
                <button type="button" className={small} disabled={i === 0} aria-label={`Monter ${c.label}`} onClick={() => move(i, -1)}>↑</button>
                <button type="button" className={small} disabled={i === config.cases.length - 1} aria-label={`Descendre ${c.label}`} onClick={() => move(i, 1)}>↓</button>
              </div>
              {isOpen ? (
                <CaseFields value={c} versions={versions} onMedia={onMedia} onChange={(patch) => patchCase(c.id, patch)} onTry={() => tryOut(c.id)} onRemove={() => remove(c)} />
              ) : null}
            </li>
          )
        })}
      </ul>
      <button type="button" className={soft} disabled={config.cases.length >= L.cases} onClick={add}>＋ Ajouter une case</button>

      <h2 className="mt-4 text-2xl font-bold text-gold">✏️ Les textes</h2>
      <p className="text-cream/80">Un texte vidé n’est plus affiché (sauf sur les boutons).</p>
      {(['tv', 'phone'] as const).map((where) => (
        <div key={where} className={card}>
          <h3 className="text-xl font-bold text-gold-light">{where === 'tv' ? '📺 Sur la télé' : '📱 Sur les téléphones'}</h3>
          {WHEEL_TEXT_FIELDS.filter((f) => f.where === where).map((f) => (
            <TextField key={f.key} label={f.label} value={config.texts[f.key]} max={'required' in f ? L.button : L.text} placeholder={f.value || 'rien'}
              onChange={(v) => change({ ...config, texts: { ...config.texts, [f.key]: v } })} />
          ))}
        </div>
      ))}

      <h2 className="mt-4 text-2xl font-bold text-gold">🖼️ Autres images et sons</h2>
      <PictureCard slot="coupable" title="😈 Celui qui a lancé" when="Petite photo à côté de son nom, sur la télé et les téléphones. Une tête détourée (PNG à fond transparent) rend mieux."
        version={versions.coupable} origin={<span className="text-6xl leading-none">😈</span>} onChange={onMedia('coupable')} />
      <PictureCard slot="dilemme" title="😰 Le grand dilemme" when="Sur les téléphones de l’équipe : lancer la roue, ou la ranger ?"
        version={versions.dilemme} origin={<SweatyMonkey className="h-24" />} onChange={onMedia('dilemme')} />
      <SoundCard slot="perdu" title="💀 Points perdus" when="La roue s’arrête sur une case qui fait perdre des points et qui n’a pas son propre son."
        custom={versions.perdu !== undefined} onChange={onMedia('perdu')} />

      <button type="button" className={`${soft} mt-4`} onClick={() => {
        if (window.confirm('Remettre les cases, les textes et les réglages d’origine ? Rien n’est changé pour de bon tant que tu n’enregistres pas.')) change(DEFAULT_WHEEL)
      }}>↺ Repartir de la roue d’origine</button>

      <div className="fixed inset-x-0 bottom-0 z-30 border-t border-gold/40 bg-velvet/95 px-6 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-3 backdrop-blur">
        <div className="mx-auto flex w-full max-w-3xl flex-wrap items-center gap-3">
          <button type="button" disabled={busy || !dirty} className={btn} onClick={() => void save()}>{busy ? 'Un instant…' : '✓ Enregistrer la roue'}</button>
          {note ? <p role={note.bad ? 'alert' : 'status'} className={`min-w-0 flex-1 text-sm ${note.bad ? 'text-red-300' : 'text-gold-light'}`}>{note.text}</p>
            : <p className="min-w-0 flex-1 text-sm text-cream/70">{dirty ? 'Changements pas encore enregistrés.' : 'Tout est enregistré.'}</p>}
        </div>
      </div>
    </div>
  )
}

function checkDraft(raw: string): WheelConfig | null {
  try {
    const value = JSON.parse(raw) as WheelConfig
    // Un brouillon peut être incomplet (nom vide…) : on le rend tel quel s'il a la bonne forme.
    const filled = { ...value, cases: value.cases.map((c) => ({ ...c, label: c.label || '?', emoji: c.emoji || '?' })) }
    return Array.isArray(value.cases) && (checkWheelConfig(value).ok || checkWheelConfig(filled).ok) ? { ...DEFAULT_WHEEL, ...value, texts: { ...DEFAULT_WHEEL.texts, ...value.texts } } : null
  } catch {
    return null
  }
}

function CaseFields({ value: c, versions, onMedia, onChange, onTry, onRemove }: {
  value: WheelCase
  versions: AmbianceVersions
  onMedia: (slot: AmbianceSlot) => (version?: number) => void
  onChange: (patch: Partial<WheelCase>) => void
  onTry: () => void
  onRemove: () => void
}) {
  const big = wheelSlot(c.id)
  const disk = wheelDiskSlot(c.id)
  const sound = wheelSoundSlot(c.id)
  const kind = effectId(c)
  return (
    <div className="flex flex-col gap-4 p-2">
      <TextField label="Nom (dans la liste, et en grand quand elle sort)" value={c.label} max={L.label} onChange={(label) => onChange({ label })} />
      <TextField label="Ce qui se passe, en une phrase (secret jusqu’à ce que la case sorte, si la roue est secrète)" value={c.detail} max={L.detail} placeholder="rien" onChange={(detail) => onChange({ detail })} />
      <PictureCard key={disk} slot={disk} title="🎡 Photo sur la roue" when="Petite, en rond, sur la roue et dans la liste : un visage bien au centre. Une image nettement plus large que haute est montrée entière, dans un cadre."
        version={versions[disk]} origin={<Borrowed slot={big} version={versions[big]} emoji={c.emoji} />} onChange={onMedia(disk)} />
      <PictureCard key={big} slot={big} title="🖼️ Photo en grand, quand la case sort" when="À côté de la roue sur la télé, et sur les téléphones. Elle est montrée entière."
        version={versions[big]} origin={<Borrowed slot={disk} version={versions[disk]} emoji={c.emoji} />} onChange={onMedia(big)} />
      <SoundCard key={sound} slot={sound} title="🔊 Son ou musique" when={kind === 'loss' ? 'Joué sur la télé quand la roue s’arrête dessus, 30 secondes au plus. Sans lui : le son « Points perdus ».' : 'Joué sur la télé quand la roue s’arrête dessus, 30 secondes au plus. Un MP3, ou une vidéo dont on garde le son : tu choisis le passage.'}
        custom={versions[sound] !== undefined} onChange={onMedia(sound)} />
      <Field label="Ce que l’appli fait toute seule">
        <select
          value={kind}
          onChange={(e) => {
            const id = e.target.value as EffectId
            onChange({ effect: makeEffect(id, effectPoints(c.effect)), ...(['gain', 'steal', 'double', 'vie'].includes(id) ? { tone: 'bonus' as const } : id === 'loss' || id === 'vie-perdue' ? { tone: 'malus' as const } : {}) })
          }}
          className={`${field} w-full`}
        >
          {EFFECTS.map((e) => <option key={e.id} value={e.id}>{e.label}</option>)}
        </select>
      </Field>
      {'points' in c.effect ? <Stepper label="Combien de points ?" value={effectPoints(c.effect)} min={1} max={L.points} onChange={(n) => onChange({ effect: makeEffect(kind, n) })} /> : null}
      <Stepper label="Combien de fois sur la roue ? (plus souvent = plus de chances)" value={c.count} min={1} max={L.count} onChange={(count) => onChange({ count })} />
      <div className="flex flex-col gap-1">
        <span className="text-sm text-cream/80">Genre (couleur du nom dans la liste)</span>
        <div className="grid grid-cols-3 gap-2">
          {TONES.map((t) => (
            <button key={t.id} type="button" aria-pressed={c.tone === t.id} onClick={() => onChange({ tone: t.id })} className={`min-h-11 rounded-xl font-bold ${c.tone === t.id ? t.on : 'bg-white/10 text-cream/80'}`}>{t.label}</button>
          ))}
        </div>
      </div>
      <div className="flex flex-wrap items-end gap-3">
        <Field label="Couleur sur la roue">
          <input type="color" value={wheelColor(c)} onChange={(e) => onChange({ color: e.target.value })} className="h-12 w-20 rounded-xl bg-bordeaux p-1" />
        </Field>
        {c.color ? <button type="button" className={soft} onClick={() => onChange({ color: undefined })}>↺ Automatique</button> : <p className="pb-3 text-sm text-cream/60">automatique, selon le genre</p>}
      </div>
      <TextField label="Emoji (montré tant qu’il n’y a pas de photo)" value={c.emoji} max={L.emoji} onChange={(emoji) => onChange({ emoji })} />
      <div className="flex flex-wrap gap-2">
        <button type="button" className={soft} onClick={onTry}>▶ La voir sortir</button>
        <button type="button" className="min-h-12 rounded-2xl border border-red-300/60 px-4 py-2 font-bold text-red-300 active:bg-white/10" onClick={onRemove}>🗑 Supprimer</button>
      </div>
    </div>
  )
}

/** Emplacement vide : ce qui est montré à la place, l'autre photo de la case ou son emoji. */
function Borrowed({ slot, version, emoji }: { slot: AmbianceSlot; version?: number; emoji: string }) {
  if (version === undefined) return <span className="text-6xl leading-none">{emoji}</span>
  return (
    <span className="flex h-full w-full flex-col items-center justify-center gap-1">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={ambianceUrl(slot, version)} alt="" className="min-h-0 w-full flex-1 rounded-xl object-contain opacity-50" />
      <span className="text-center text-xs leading-tight text-cream/70">la même que l’autre</span>
    </span>
  )
}

function Field({ label, children }: { label: string; children: ReactNode }) {
  return <label className="flex flex-col gap-1 text-sm text-cream/80">{label}{children}</label>
}

function TextField({ label, value, max, placeholder, onChange }: { label: string; value: string; max: number; placeholder?: string; onChange: (v: string) => void }) {
  return (
    <Field label={label}>
      <input type="text" value={value} maxLength={max} placeholder={placeholder} onChange={(e) => onChange(e.target.value)} className={`${field} w-full placeholder:text-cream/35`} />
    </Field>
  )
}

function Stepper({ label, value, min, max, onChange }: { label: string; value: number; min: number; max: number; onChange: (v: number) => void }) {
  return (
    <div role="group" aria-label={label} className="flex items-center justify-between gap-3">
      <span className="text-cream/90">{label}</span>
      <span className="flex shrink-0 items-center gap-2">
        <button type="button" className={small} aria-label="Moins" disabled={value <= min} onClick={() => onChange(value - 1)}>−</button>
        <output className="w-9 text-center text-xl font-bold tabular-nums">{value}</output>
        <button type="button" className={small} aria-label="Plus" disabled={value >= max} onClick={() => onChange(value + 1)}>+</button>
      </span>
    </div>
  )
}

function Toggle({ label, hint, on, onChange }: { label: string; hint: string; on: boolean; onChange: (v: boolean) => void }) {
  return (
    <label className="flex items-start gap-3">
      <input type="checkbox" checked={on} onChange={(e) => onChange(e.target.checked)} className="mt-1 size-6 shrink-0 accent-[#C9A24B]" />
      <span>{label}<span className="block text-sm text-cream/65">{hint}</span></span>
    </label>
  )
}

/** La vraie page, à la taille d'une télé ou d'un téléphone, réduite pour tenir ici. */
function PreviewFrame({ view }: { view: 'tv' | 'phone' }) {
  const [width, height] = view === 'tv' ? [1920, 1080] : [390, 720]
  const box = useRef<HTMLDivElement>(null)
  const [room, setRoom] = useState(0)
  useEffect(() => {
    const el = box.current
    if (!el) return
    const watch = new ResizeObserver(([e]) => setRoom(e.contentRect.width))
    watch.observe(el)
    return () => watch.disconnect()
  }, [])
  const scale = Math.min(view === 'tv' ? Infinity : 0.75, room / width)
  return (
    <div ref={box} className="w-full">
      <div className="relative mx-auto overflow-hidden rounded-2xl border-2 border-gold/60 bg-black" style={{ width: width * scale, height: height * scale }}>
        {room > 0 ? (
          <iframe src="/atelier/roue/apercu" title="Essai de la roue" allow="autoplay" className="absolute left-0 top-0 origin-top-left border-0" style={{ width, height, transform: `scale(${scale})` }} />
        ) : null}
      </div>
    </div>
  )
}
