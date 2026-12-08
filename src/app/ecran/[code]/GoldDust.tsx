/**
 * Paillettes dorées qui montent doucement sur tout l'écran (comme celles autour du trophée), en CSS pur.
 * Positions, tailles et rythmes déterministes : pas d'aléa au rendu (pas d'écart d'hydratation).
 */
export function GoldDust({ count = 150 }: { count?: number }) {
  return (
    <div aria-hidden className="pointer-events-none fixed inset-0 overflow-hidden">
      {Array.from({ length: count }, (_, i) => {
        const size = 2 + ((i * 7) % 4) // 2 à 5 px
        return (
          <span
            key={i}
            className="gold-dust"
            style={{
              left: `${(i * 61) % 100}%`,
              width: size,
              height: size,
              animationDuration: `${9 + ((i * 11) % 9)}s, ${1.6 + ((i * 3) % 5) * 0.4}s`,
              animationDelay: `${-((i * 17) % 90) / 5}s, ${-((i * 7) % 20) / 10}s`,
            }}
          />
        )
      })}
    </div>
  )
}
