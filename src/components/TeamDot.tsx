/**
 * Pastille ronde de la couleur d'une équipe, avec une coche (✓), une croix (✗) ou un tiret (—) dedans.
 * Sur la télé, jamais le nom : des noms à rallonge chargeraient l'écran (le nom reste lu par les lecteurs d'écran).
 */
export function TeamDot({ team, mark = '✓', size = '5vh', dim = false, label }: {
  team: { name: string; color: string }
  /** null : pastille vide. */
  mark?: '✓' | '✗' | '—' | null
  size?: string
  dim?: boolean
  /** Texte lu par les lecteurs d'écran (par défaut : le nom de l'équipe). */
  label?: string
}) {
  return (
    <span
      role="img"
      aria-label={label ?? team.name}
      title={team.name}
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-black leading-none text-cream border-2 border-cream/60 ${dim ? 'opacity-50' : ''}`}
      style={{ backgroundColor: team.color, width: size, height: size, fontSize: `calc(${size} * 0.55)` }}
    >
      {mark}
    </span>
  )
}
