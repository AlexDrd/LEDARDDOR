'use client'

import Link from 'next/link'
import { ambianceUrl } from '@/client/ambiance'
import { AWKWARD_VARIANTS, AwkwardFace } from '@/components/AwkwardFace'
import { MonkeyHead } from '@/components/theme/MonkeyHead'
import { REACTIONS, type AmbianceVersions, type SoundSlot } from '@/lib/ambiance'
import { PictureCard, SoundCard, card } from './cards'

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
        when="De temps en temps, 2 secondes sur un bord de la télé, à côté d’une mauvaise réponse. Au jeu du raciste : à chaque mauvaise réponse, sur tout l’écran. Choisis une tête tournée vers la droite, si possible détourée."
        version={versions.choc}
        origin={versions.singe === undefined ? <MonkeyHead className="h-24" /> : (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={ambianceUrl('singe', versions.singe)} alt="" className="h-full w-full rounded-xl object-contain" />
        )}
        extra={(image) => <Variants image={image ?? (versions.singe === undefined ? undefined : ambianceUrl('singe', versions.singe))} />}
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
    </div>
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
