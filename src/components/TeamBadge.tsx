import { AvatarIcon } from './AvatarIcon'
import { textOn } from '@/lib/team-colors'

/** Pastille d'équipe : couleur de l'équipe, liseré doré (visible sur le velours). */
export function TeamBadge({ name, color, detail, avatar }: { name: string; color: string; detail?: string; avatar?: string }) {
  return (
    <span
      className="inline-flex max-w-full items-center gap-2 whitespace-nowrap rounded-full px-4 py-1.5 text-[clamp(0.8rem,4vw,1rem)] font-bold leading-tight shadow-[0_0_0_2px_#C9A24B]"
      style={{ backgroundColor: color, color: textOn(color) }}
    >
      <AvatarIcon id={avatar} size="1.9em" className="-my-1" />
      <span className="min-w-0 truncate">{name}</span>
      {detail ? <span className="shrink-0 font-elegant text-[0.9em] font-medium italic opacity-90">{detail}</span> : null}
    </span>
  )
}
