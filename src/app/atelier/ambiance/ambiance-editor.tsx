'use client'

import Link from 'next/link'
import { useRef, useState } from 'react'
import { ambianceUrl } from '@/client/ambiance'
import { AWKWARD_VARIANTS, AwkwardFace } from '@/components/AwkwardFace'
import { MonkeyHead } from '@/components/theme/MonkeyHead'
import { avatarFile, useOffered } from '@/client/avatars'
import { REACTIONS, emptyReactions, type AmbianceVersions, type ReactionSlot, type SoundSlot } from '@/lib/ambiance'
import { reactionIdeas } from '@/lib/avatar-groups'
import { reactionMove } from '@/lib/reaction-moves'
import { avatarLabel } from '@/lib/avatars'
import { EmojiButtons, EmojiGrid, PictureCard, SoundCard, card, message, sendPicture, soft } from './cards'

const SOUNDS: { slot: SoundSlot; title: string; when: string }[] = [
  { slot: 'rappel', title: '🚢 Rappel à l’ordre', when: 'Bouton « 🚢 Chut ! » en haut de la télécommande.' },
  { slot: 'ascenseur', title: '🛗 Musique d’ascenseur', when: 'En fond et en boucle, quand personne n’a répondu depuis 20 secondes (se coupe dans la télécommande, Ambiance).' },
]

/** Sons et image joués sur la télé : écouter, remplacer (fichier ou micro), couper le passage voulu, revenir à l'origine. */
export function AmbianceEditor({ versions }: { versions: AmbianceVersions }) {
  return (
    <div className="flex flex-col gap-4">
      <p className="text-cream/80">
        Importe un fichier du téléphone ou du PC (un son, ou une vidéo dont on garde le son), ou enregistre au micro, puis
        choisis le passage à garder. La télé prend les changements à sa prochaine ouverture.
      </p>
      <Link href="/atelier/roue" className={`${card} text-lg font-bold text-gold-light`}>🎡 La roue des jokers a sa propre page (cases, photos, sons, textes) ›</Link>
      {SOUNDS.map((s) => <SoundCard key={s.slot} {...s} custom={versions[s.slot] !== undefined} />)}
      <PictureCard
        slot="choc"
        title="😱 Singe choqué"
        when="De temps en temps, 2 secondes n’importe où sur la télé, à côté d’une mauvaise réponse. Sur tout l’écran : à chaque mauvaise réponse au jeu du raciste, et quand tout le monde se trompe à « CrossFit ou gang bang » ou « La taille, ça compte ? ». Choisis une tête tournée vers la droite, si possible détourée."
        version={versions.choc}
        origin={versions.singe === undefined ? <MonkeyHead className="h-24" /> : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={ambianceUrl('singe', versions.singe)} alt="" className="h-full w-full rounded-xl object-contain" />
        )}
        extra={(image) => <Variants image={image ?? (versions.singe === undefined ? undefined : ambianceUrl('singe', versions.singe))} />}
      />
      <ReactionCards initial={versions} />
    </div>
  )
}

function ReactionCards({ initial }: { initial: AmbianceVersions }) {
  const [versions, setVersions] = useState(initial)
  /** Emoji ajouté ici dans chaque place : coché dans les listes tant qu'il y reste. */
  const [placed, setPlaced] = useState<Partial<Record<ReactionSlot, string>>>({})
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState<string | null>(null)
  const [all, setAll] = useState(false)
  const files = useRef<HTMLInputElement>(null)
  const ideas = reactionIdeas(useOffered())
  const empty = emptyReactions(versions)
  const shown = REACTIONS.filter((r) => r.emoji || versions[r.slot] !== undefined)
  const used = Object.values(placed).filter((id) => id !== undefined)

  function changed(slot: ReactionSlot, at: number | undefined, emoji?: string) {
    setVersions((v) => ({ ...v, [slot]: at }))
    setPlaced((p) => {
      const next = { ...p }
      if (emoji) next[slot] = emoji
      else delete next[slot]
      return next
    })
  }

  async function addEmoji(id: string) {
    const slot = empty[0]
    if (!slot) return
    setBusy(true)
    setNote('Envoi…')
    try {
      await sendPicture(slot, await avatarFile(id))
      changed(slot, Date.now(), id)
      setNote(`${avatarLabel(id)} : ajouté !`)
    } catch (e) {
      setNote(message(e))
    }
    setBusy(false)
  }

  async function importAll(list: File[]) {
    setBusy(true)
    const problems: string[] = []
    const slots = [...empty]
    let done = 0
    for (const [i, f] of list.entries()) {
      const slot = slots[0]
      if (!slot) {
        problems.push(`Plus de place pour : ${list.slice(i).map((x) => x.name).join(', ')}.`)
        break
      }
      setNote(`Envoi ${i + 1} sur ${list.length}…`)
      try {
        await sendPicture(slot, f)
        slots.shift()
        done++
        changed(slot, Date.now())
      } catch (e) {
        problems.push(`${f.name} : ${message(e)}`)
      }
    }
    setNote([`${done} image${done > 1 ? 's' : ''} en place.`, ...problems].join(' '))
    setBusy(false)
  }

  return (
    <>
      <h2 className="mt-4 text-2xl font-bold text-gold">🍅 Réactions des joueurs</h2>
      <p className="text-cream/80">
        Une fois la réponse tombée, les joueurs les envoient voler sur la télé. Chaque choix est enregistré tout de suite.
      </p>
      <section className={card} aria-label="Ajouter des réactions">
        <div>
          <h3 className="text-xl font-bold text-gold-light">➕ Ajouter des réactions</h3>
          <p className="text-sm text-cream/70">
            {shown.length} en place, {empty.length === 0 ? 'plus aucune place libre : retires-en une pour en ajouter' : `encore ${empty.length} place${empty.length > 1 ? 's' : ''}`}.
          </p>
        </div>
        {empty.length > 0 ? (
          <>
            {ideas.length > 0 ? (
              <>
                <p className="font-bold text-cream">💡 Des idées : touche, c’est ajouté</p>
                <EmojiButtons avatars={ideas} used={used} disabled={busy} onPick={(id) => void addEmoji(id)} />
              </>
            ) : null}
            <div className="flex flex-wrap gap-2">
              <button type="button" aria-expanded={all} className={soft} onClick={() => setAll((v) => !v)}>😀 {all ? 'Fermer la liste' : 'Voir tous les emojis'}</button>
              <button type="button" disabled={busy} className={soft} onClick={() => files.current?.click()}>📁 Mes images (plusieurs à la fois)</button>
            </div>
            {all ? <EmojiGrid used={used} disabled={busy} onPick={(id) => void addEmoji(id)} /> : null}
            <p className="text-sm text-cream/70">Un mème ou un visage découpé (PNG à fond transparent) rend mieux ; un GIF reste animé.</p>
          </>
        ) : null}
        <input
          ref={files}
          type="file"
          accept="image/*"
          multiple
          hidden
          onChange={(e) => {
            const list = [...(e.target.files ?? [])]
            e.target.value = ''
            if (list.length) void importAll(list)
          }}
        />
        {note ? <p role="status" className="text-sm text-gold-light">{note}</p> : null}
      </section>
      <div className="grid gap-3 sm:grid-cols-2">
        {shown.map((r) => (
          <PictureCard key={r.slot} slot={r.slot} title={r.label} emojis removable={!r.emoji} version={versions[r.slot]}
            onChange={(at) => changed(r.slot, at)}
            when={reactionMove(r.slot, versions[r.slot] !== undefined).text}
            origin={<span className="text-6xl leading-none">{r.emoji}</span>} />
        ))}
      </div>
    </>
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
