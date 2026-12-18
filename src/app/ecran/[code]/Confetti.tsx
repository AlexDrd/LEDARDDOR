const COLORS = ['#C9A24B', '#F1C95B', '#FFF3C4', '#E8C77A', '#9C7630', '#F4E6CC']

/** Confettis sur tout l'écran, en CSS pur (positions et tailles déterministes, pas d'aléa au rendu). */
export function Confetti({ count = 80 }: { count?: number }) {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
      {Array.from({ length: count }, (_, i) => (
        <span
          key={i}
          className="tv-confetti"
          style={{
            left: `${(i * 37.3) % 100}%`,
            // De 18 à 34 px de large : visibles du fond du salon.
            width: 18 + ((i * 7) % 5) * 4,
            height: 26 + ((i * 11) % 5) * 5,
            backgroundColor: COLORS[i % COLORS.length],
            animationDuration: `${5 + (i % 6) * 0.9}s`,
            animationDelay: `${-((i * 13) % 97) / 10}s`,
          }}
        />
      ))}
    </div>
  )
}
