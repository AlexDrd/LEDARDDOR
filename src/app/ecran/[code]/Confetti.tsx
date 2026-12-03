const COLORS = ['#B8864B', '#E63946', '#1D7BF2', '#2BB673', '#F4A300', '#FFFFFF']

/** Confettis en CSS pur (positions déterministes, pas d'aléa au rendu). */
export function Confetti() {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
      {Array.from({ length: 40 }, (_, i) => (
        <span
          key={i}
          className="tv-confetti"
          style={{
            left: `${(i * 37) % 100}%`,
            backgroundColor: COLORS[i % COLORS.length],
            animationDuration: `${3 + (i % 5) * 0.7}s`,
            animationDelay: `${-((i * 13) % 30) / 10}s`,
          }}
        />
      ))}
    </div>
  )
}
