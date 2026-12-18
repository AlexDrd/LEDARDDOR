'use client'

import { useEffect, useRef, useState, type ReactNode } from 'react'
import { ambianceUrl, hasDefaultSound, playBuffer, playDefaultSound } from '@/client/ambiance'
import { unlockAudio } from '@/client/audio'
import { resizeImage } from '@/client/media'
import { channelsOf, decodeSound, useRecorder } from '@/client/use-recorder'
import { btn } from '@/components/AtelierShell'
import { AWKWARD_VARIANTS, AwkwardFace } from '@/components/AwkwardFace'
import { MonkeyHead } from '@/components/theme/MonkeyHead'
import { SweatyMonkey } from '@/components/theme/SweatyMonkey'
import { REACTIONS, WHEEL_PICTURES, maxSoundSeconds, type AmbianceSlot, type AmbianceVersions, type ImageSlot, type SoundSlot } from '@/lib/ambiance'
import { cutMono, encodeWav, soundBounds } from '@/lib/wav'

const card = 'flex flex-col gap-3 rounded-2xl border border-gold/30 bg-white/5 p-4'
const soft = 'flex min-h-12 items-center justify-center rounded-2xl border border-gold/50 px-4 py-2 font-bold text-gold-light disabled:opacity-40 active:bg-white/10'

const SOUNDS: { slot: SoundSlot; title: string; when: string }[] = [
  { slot: 'perdu', title: '💀 Points perdus', when: 'La roue s’arrête sur −1 ou −3 points.' },
  { slot: 'relance', title: '💪 Allez, on s’accroche !', when: 'La roue s’arrête sur cette case (on relance la roue).' },
  { slot: 'rappel', title: '🚢 Rappel à l’ordre', when: 'Bouton « 🚢 Chut ! » en haut de la télécommande.' },
  { slot: 'ascenseur', title: '🛗 Musique d’ascenseur', when: 'En fond et en boucle, quand personne n’a répondu depuis 20 secondes (se coupe dans la télécommande, Ambiance).' },
]

async function check(res: Response): Promise<void> {
  if (res.ok) return
  const body = (await res.json().catch(() => ({}))) as { error?: string }
  throw new Error(body.error ?? 'Enregistrement impossible, réessaie.')
}
async function send(slot: AmbianceSlot, file: Blob): Promise<void> {
  const form = new FormData()
  form.set('slot', slot)
  form.set('file', new File([file], slot, { type: file.type }))
  await check(await fetch('/api/host/ambiance', { method: 'POST', body: form }))
}
const reset = async (slot: AmbianceSlot) => check(await fetch(`/api/host/ambiance?slot=${slot}`, { method: 'DELETE' }))
const message = (e: unknown) => (e instanceof Error ? e.message : 'Action impossible, réessaie.')

/** Sons et image joués sur la télé : écouter, remplacer (fichier ou micro), couper le passage voulu, revenir à l'origine. */
export function AmbianceEditor({ versions }: { versions: AmbianceVersions }) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-cream/80">
        Importe un fichier du téléphone ou du PC (un son, ou une vidéo dont on garde le son), ou enregistre au micro, puis
        choisis le passage à garder. La télé prend les changements à sa prochaine ouverture.
      </p>
      {SOUNDS.map((s) => <SoundCard key={s.slot} {...s} custom={versions[s.slot] !== undefined} />)}
      <PictureCard
        slot="choc"
        title="😱 Singe choqué"
        when="De temps en temps, 2 secondes sur un bord de la télé, à côté d’une mauvaise réponse. Choisis une tête tournée vers la droite, si possible détourée."
        version={versions.choc}
        origin={versions.singe === undefined ? <MonkeyHead className="h-24" /> : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={ambianceUrl('singe', versions.singe)} alt="" className="h-full w-full rounded-xl object-contain" />
        )}
        extra={(image) => <Variants image={image ?? (versions.singe === undefined ? undefined : ambianceUrl('singe', versions.singe))} />}
      />
      <PictureCard
        slot="singe"
        title="🐒 Singe de la roue"
        when="Au centre de la roue des jokers."
        version={versions.singe}
        origin={<MonkeyHead className="h-24" />}
      />
      <PictureCard
        slot="dilemme"
        title="😰 Le grand dilemme"
        when="Sur les téléphones de l’équipe : lancer la roue, ou la ranger ?"
        version={versions.dilemme}
        origin={<SweatyMonkey className="h-24" />}
      />
      <h2 className="mt-4 text-2xl font-bold text-gold">🍅 Réactions des joueurs</h2>
      <p className="text-cream/80">
        Une fois la réponse tombée, les joueurs les envoient voler sur la télé. Un mème ou un visage découpé (PNG à fond
        transparent) rend mieux, un GIF reste animé. Les réactions 4 à 6 apparaissent sur les téléphones dès qu’elles ont une image.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {REACTIONS.map((r) => (
          <PictureCard key={r.slot} slot={r.slot} title={r.label} version={versions[r.slot]}
            when={r.slot === 'reaction-tomate' ? 'Lancée, elle s’écrase sur l’écran.' : 'Monte en flottant sur l’écran.'}
            origin={r.emoji ? <span className="text-6xl leading-none">{r.emoji}</span> : <span className="text-4xl text-cream/40">＋</span>} />
        ))}
      </div>
      <h2 className="mt-4 text-2xl font-bold text-gold">🎡 Images de la roue</h2>
      <p className="text-cream/80">
        Un mème ou un visage drôle par case, à la place de l’emoji. Choisis une photo où le visage est au centre : elle est
        montrée en rond sur la roue, puis entière quand la case sort.
      </p>
      <div className="grid gap-3 sm:grid-cols-2">
        {WHEEL_PICTURES.map(({ slot, segment }) => (
          <PictureCard key={slot} slot={slot} title={segment.label} when={segment.detail} version={versions[slot]}
            origin={<span className="text-6xl leading-none">{segment.emoji}</span>} />
        ))}
      </div>
    </div>
  )
}

function SoundCard({ slot, title, when, custom: initial }: { slot: SoundSlot; title: string; when: string; custom: boolean }) {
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
        playing.current = playBuffer(ctx, await ctx.decodeAudioData(wav(draft)))
      } else if (custom) {
        const res = await fetch(ambianceUrl(slot, Date.now()))
        if (!res.ok) throw new Error('Son introuvable.')
        playing.current = playBuffer(ctx, await ctx.decodeAudioData(await res.arrayBuffer()))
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

/** Toutes les variantes du singe gêné ; la télé les fait défiler dans cet ordre. */
function Variants({ image }: { image?: string }) {
  return (
    <details className="rounded-xl bg-black/20 px-3 py-2">
      <summary className="cursor-pointer font-bold text-gold-light">👀 Voir ses {AWKWARD_VARIANTS.length} variantes</summary>
      <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
        {AWKWARD_VARIANTS.map((v) => (
          <li key={v.id} className="flex flex-col items-center justify-end gap-2 overflow-hidden rounded-xl bg-black/30 p-3 text-center text-sm">
            <AwkwardFace variant={v} image={image} size="5rem" />
            {v.label}
          </li>
        ))}
      </ul>
    </details>
  )
}

function PictureCard({ slot, title, when, version: initial, origin, extra }: {
  slot: ImageSlot
  title: string
  when: string
  /** Date de l'image en place (absente : image d'origine). */
  version?: number
  origin: ReactNode
  /** Complément sous l'image (reçoit l'adresse de l'image en place). */
  extra?: (image?: string) => ReactNode
}) {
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
            <img src={ambianceUrl(slot, version)} alt="" className={`h-full w-full ${!slot.startsWith('roue-') ? 'rounded-xl object-contain' : 'rounded-full object-cover ring-2 ring-gold'}`} />
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <button type="button" disabled={busy} className={soft} onClick={() => file.current?.click()}>📁 {version === undefined ? 'Mettre une image' : 'Changer'}</button>
          {version !== undefined ? (
            <button type="button" disabled={busy} className={soft} onClick={() => void act(() => reset(slot), undefined, 'Image d’origine remise.')}>↺ Origine</button>
          ) : null}
        </div>
      </div>
      {extra?.(version === undefined ? undefined : ambianceUrl(slot, version))}
      <input
        ref={file}
        type="file"
        accept="image/*"
        hidden
        onChange={(e) => {
          const f = e.target.files?.[0]
          e.target.value = ''
          if (f) void act(async () => send(slot, slot === 'choc' || slot.startsWith('reaction-') ? await resizeImage(f, 500, true) : await resizeImage(f, 800)), Date.now(), 'Image enregistrée !')
        }}
      />
      {note ? <p role="status" className="text-sm text-gold-light">{note}</p> : null}
    </section>
  )
}
