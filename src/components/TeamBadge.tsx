import { textOn } from '@/lib/team-colors'

/** Pastille d'équipe : couleur de l'équipe, liseré doré (visible sur le velours). */
export function TeamBadge({ name, color, detail }: { name: string; color: string; detail?: string }) {
  return (
    <span
      className="inline-flex items-center gap-2 rounded-full px-5 py-2 text-lg font-bold shadow-[0_0_0_2px_#C9A24B]"
      style={{ backgroundColor: color, color: textOn(color) }}
    >
      {name}
      {detail ? <span className="font-elegant text-base font-medium italic opacity-90">{detail}</span> : null}
    </span>
  )
}
