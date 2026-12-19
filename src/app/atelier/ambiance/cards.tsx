'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ambianceUrl, hasDefaultSound, levelBuffer, playBuffer, playDefaultSound } from '@/client/ambiance'
import { unlockAudio } from '@/client/audio'
import { avatarFile, useOffered } from '@/client/avatars'
import { resizeImage } from '@/client/media'
import { channelsOf, decodeSound, useRecorder } from '@/client/use-recorder'
import { AvatarIcon } from '@/components/AvatarIcon'
import { AvatarTabs } from '@/components/AvatarTabs'
import { btn } from '@/components/AtelierShell'
import { maxSoundSeconds, type AmbianceSlot, type ImageSlot, type SoundSlot } from '@/lib/ambiance'
import { avatarLabel } from '@/lib/avatars'
import { cutMono, encodeWav, soundBounds } from '@/lib/wav'

export const card = 'flex flex-col gap-3 rounded-2xl border border-gold/30 bg-white/5 p-4'
export const soft = 'flex min-h-12 items-center justify-center rounded-2xl border border-gold/50 px-4 py-2 font-bold text-gold-light disabled:opacity-40 active:bg-white/10'

export async function checkResponse(res: Response): Promise<void> {
  if (res.ok) return
  const body = (await res.json().catch(() => ({}))) as { error?: string }
  throw new Error(body.error ?? 'Enregistrement impossible, réessaie.')
}
async function send(slot: AmbianceSlot, file: Blob): Promise<void> {
  const form = new FormData()
  form.set('slot', slot)
  form.set('file', new File([file], slot, { type: file.type }))
  await checkResponse(await fetch('/api/host/ambiance', { method: 'POST', body: form }))
}
/** Image réduite selon son emplacement, puis enregistrée (un GIF reste animé). */
export async function sendPicture(slot: ImageSlot, file: File): Promise<void> {
  const small = slot === 'choc' || slot === 'coupable' || slot.startsWith('reaction-') || slot.startsWith('disque-')
  await send(slot, small ? await resizeImage(file, 500, true) : await resizeImage(file, 800))
}
const reset = async (slot: AmbianceSlot) => checkResponse(await fetch(`/api/host/ambiance?slot=${slot}`, { method: 'DELETE' }))
export const message = (e: unknown) => (e instanceof Error ? e.message : 'Action impossible, réessaie.')

/** Un son de la soirée : écouter, remplacer (fichier ou micro), couper le passage voulu, revenir à l'origine. */
export function SoundCard({ slot, title, when, custom: initial, onChange }: {
  slot: SoundSlot
  title: string
  when: string
  custom: boolean
  /** Son remplacé (sa date) ou retiré. */
  onChange?: (version?: number) => void
}) {
  const [custom, setCustom] = useState(initial)
  const [draft, setDraft] = useState<AudioBuffer | null>(null)
  const [range, setRange] = useState({ start: 0, end: 0 })
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const file = useRef<HTMLInputElement>(null)
  const playing = useRef<AudioBufferSourceNode | null>(null)

  function silence() {
    playing.current?.stop()
    playing.current = null
  }
  // Page quittée : lecture coupée.
  useEffect(() => () => { playing.current?.stop() }, [])
  const limit = maxSoundSeconds(slot)
  const { recording, record, stop } = useRecorder({ onSound: (blob) => void open(blob), onError: setNote })

  async function open(blob: Blob) {
    setBusy(true)
    setNote(null)
    try {
      const buffer = await decodeSound(blob)
      const b = soundBounds(channelsOf(buffer), buffer.sampleRate)
      setDraft(buffer)
      setRange({ start: b.start, end: Math.min(b.end, b.start + limit) })
    } catch (e) {
      setNote(message(e))
    } finally {
      setBusy(false)
    }
  }

  const wav = (b: AudioBuffer) => encodeWav(cutMono(channelsOf(b), b.sampleRate, range.start, range.end), b.sampleRate)

  async function listen() {
    silence()
    setNote(null)
    const ctx = unlockAudio()
    if (!ctx) return
    try {
      if (draft) {
        playing.current = playBuffer(ctx, levelBuffer(await ctx.decodeAudioData(wav(draft))))
      } else if (custom) {
        const res = await fetch(ambianceUrl(slot, Date.now()))
        if (!res.ok) throw new Error('Son introuvable.')
        playing.current = playBuffer(ctx, levelBuffer(await ctx.decodeAudioData(await res.arrayBuffer())))
      } else {
        playDefaultSound(slot)
      }
    } catch (e) {
      setNote(message(e))
    }
  }

  async function act(fn: () => Promise<void>, done: string, isCustom: boolean) {
    setBusy(true)
    setNote(null)
    silence()
    try {
      await fn()
      setCustom(isCustom)
      onChange?.(isCustom ? Date.now() : undefined)
      setDraft(null)
      setNote(done)
    } catch (e) {
      setNote(message(e))
    } finally {
      setBusy(false)
    }
  }

  const total = draft?.duration ?? 0
  function moveStart(v: number) {
    const start = Math.min(v, Math.max(0, total - 0.1))
    setRange((r) => ({ start, end: Math.min(total, start + limit, Math.max(r.end, start + 0.1)) }))
  }
  function moveEnd(v: number) {
    const end = Math.max(v, Math.min(0.1, total))
    setRange((r) => ({ start: Math.max(0, end - limit, Math.min(r.start, end - 0.1)), end }))
  }

  return (
    <section className={card} aria-label={title}>
      <div>
        <h2 className="text-xl font-bold text-gold-light">{title}</h2>
        <p className="text-sm text-cream/70">{when}</p>
        <p className="mt-1 text-sm">{custom ? '✓ Ton son est en place.' : hasDefaultSound(slot) ? 'Son d’origine (synthétique).' : 'Aucun son pour l’instant.'}</p>
      </div>

      {draft ? (
        <div className="flex flex-col gap-3 rounded-xl bg-black/30 p-3">
          <p className="font-bold">Passage gardé : {(range.end - range.start).toFixed(1)} s sur {total.toFixed(1)} s ({limit} s au plus)</p>
          <p className="text-sm text-cream/70">Le volume se règle tout seul, au même niveau que les autres sons.</p>
          <label className="flex flex-col gap-1 text-sm">
            Début : {range.start.toFixed(1)} s
            <input type="range" min={0} max={total} step={0.05} value={range.start} onChange={(e) => moveStart(Number(e.target.value))} className="h-8 accent-[#C9A24B]" />
          </label>
          <label className="flex flex-col gap-1 text-sm">
            Fin : {range.end.toFixed(1)} s
            <input type="range" min={0} max={total} step={0.05} value={range.end} onChange={(e) => moveEnd(Number(e.target.value))} className="h-8 accent-[#C9A24B]" />
          </label>
          <div className="flex flex-wrap gap-2">
            <button type="button" className={soft} onClick={() => void listen()}>▶ Écouter le passage</button>
            <button
              type="button"
              disabled={busy}
              className={btn}
              onClick={() => void act(() => send(slot, new Blob([wav(draft)], { type: 'audio/wav' })), 'Enregistré !', true)}
            >
              ✓ Garder ce son
            </button>
            <button type="button" disabled={busy} className={soft} onClick={() => { silence(); setDraft(null) }}>Annuler</button>
          </div>
        </div>
      ) : recording ? (
        <button type="button" onClick={stop} className="min-h-12 animate-pulse rounded-2xl bg-red-700 px-5 py-2 font-bold text-cream">
          ■ Arrêter l’enregistrement
        </button>
      ) : (
        <div className="flex flex-wrap gap-2">
          {custom || hasDefaultSound(slot) ? <button type="button" disabled={busy} className={soft} onClick={() => void listen()}>▶ Écouter</button> : null}
          <button type="button" disabled={busy} className={soft} onClick={() => file.current?.click()}>📁 Importer</button>
          <button type="button" disabled={busy} className={soft} onClick={() => { setNote(null); silence(); void record() }}>🎙 Enregistrer</button>
          {custom ? (
            <button
              type="button"
              disabled={busy}
              className={soft}
              onClick={() => { if (window.confirm('Retirer ton son ?')) void act(() => reset(slot), 'Ton son est retiré.', false) }}
            >
              ↺ Retirer
            </button>
          ) : null}
        </div>
      )}
      <input
        ref={file}
        type="file"
        accept="audio/*,video/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void open(f)
        }}
      />
      {busy ? <p className="text-sm text-cream/70">Un instant…</p> : null}
      {note ? <p role="status" className="text-sm text-gold-light">{note}</p> : null}
    </section>
  )
}

/** Une image de la soirée : la remplacer ou revenir à l'origine. */
export function PictureCard({ slot, title, when, version: initial, origin, extra, emojis = false, removable = false, onChange }: {
  slot: ImageSlot
  title: string
  when: string
  /** Date de l'image en place (absente : image d'origine). */
  version?: number
  origin: ReactNode
  /** Complément sous l'image (reçoit l'adresse de l'image en place). */
  extra?: (image?: string) => ReactNode
  /** Propose aussi les emojis des joueurs. */
  emojis?: boolean
  /** Rien derrière l'image : la retirer supprime l'emplacement, au lieu de remettre une image d'origine. */
  removable?: boolean
  /** Image remplacée (sa date) ou retirée. */
  onChange?: (version?: number) => void
}) {
  const [picking, setPicking] = useState(false)
  const [version, setVersion] = useState(initial)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const file = useRef<HTMLInputElement>(null)

  async function act(fn: () => Promise<void>, next: number | undefined, done: string) {
    setBusy(true)
    setNote(null)
    try {
      await fn()
      setVersion(next)
      onChange?.(next)
      setNote(done)
    } catch (e) {
      setNote(message(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <section className={card} aria-label={title}>
      <div>
        <h3 className="text-xl font-bold text-gold-light">{title}</h3>
        <p className="text-sm text-cream/70">{when}</p>
      </div>
      <div className="flex items-center gap-4">
        <div className="flex h-24 w-24 shrink-0 items-center justify-center">
          {version === undefined ? origin : (
            // eslint-disable-next-line @next/next/no-img-element
            <img src={ambianceUrl(slot, version)} alt="" className="h-full w-full rounded-xl object-contain" />
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} className={soft} onClick={() => file.current?.click()}>📁 {version === undefined ? 'Mettre une image' : 'Changer'}</button>
          {emojis ? <button type="button" disabled={busy} aria-expanded={picking} className={soft} onClick={() => setPicking((p) => !p)}>😀 {picking ? 'Fermer' : 'Choisir un emoji'}</button> : null}
          {version !== undefined ? (
            <button type="button" disabled={busy} className={soft} onClick={() => void act(() => reset(slot), undefined, 'Image d’origine remise.')}>{removable ? '🗑 Retirer' : '↺ Origine'}</button>
          ) : null}
        </div>
      </div>
      {picking ? (
        <EmojiGrid disabled={busy} onPick={(id) => { setPicking(false); void act(async () => sendPicture(slot, await avatarFile(id)), Date.now(), `${avatarLabel(id)} : enregistré !`) }} />
      ) : null}
      {extra?.(version === undefined ? undefined : ambianceUrl(slot, version))}
      <input
        ref={file}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void act(() => sendPicture(slot, f), Date.now(), 'Image enregistrée !')
        }}
      />
      {note ? <p role="status" className="text-sm text-gold-light">{note}</p> : null}
    </section>
  )
}

interface EmojiPick { disabled: boolean; onPick: (id: string) => void; used?: readonly string[] }

/** Les emojis des joueurs, par catégorie : un appui choisit. */
export function EmojiGrid(pick: EmojiPick) {
  const offered = useOffered()
  return <AvatarTabs offered={offered}>{(avatars) => <EmojiButtons {...pick} avatars={avatars} />}</AvatarTabs>
}

/** `used` : déjà pris, cochés et éteints. */
export function EmojiButtons({ avatars, disabled, onPick, used = [] }: EmojiPick & { avatars: string[] }) {
  return (
    <div className="grid max-h-80 grid-cols-[repeat(auto-fill,minmax(3.5rem,1fr))] gap-2 overflow-y-auto rounded-xl bg-black/30 p-2">
      {avatars.map((id) => {
        const taken = used.includes(id)
        return (
          <button key={id} type="button" disabled={disabled || taken} title={avatarLabel(id)} aria-label={`${avatarLabel(id)}${taken ? ' (ajouté)' : ''}`} onClick={() => onPick(id)}
            className={`relative flex aspect-square items-center justify-center rounded-xl active:scale-95 ${taken ? 'bg-gold/30' : 'bg-black/25 hover:bg-gold/30'}`}>
            <AvatarIcon id={id} size="2.75rem" />
            {taken ? <span aria-hidden className="absolute right-0.5 top-0.5 text-sm">✅</span> : null}
          </button>
        )
      })}
    </div>
  )
}
