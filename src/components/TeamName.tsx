import { textOn } from '@/lib/team-colors'

/** Nom d'équipe en pastille de sa couleur, lisible quelle que soit la couleur choisie (même l'ébène). */
export function TeamName({ team }: { team: { name: string; color: string } }) {
  return (
    <span
      className="inline-block rounded-[0.4em] px-[0.3em] ring-2 ring-gold/80 [box-decoration-break:clone]"
      style={{ backgroundColor: team.color, color: textOn(team.color) }}
    >
      {team.name}
    </span>
  )
}
