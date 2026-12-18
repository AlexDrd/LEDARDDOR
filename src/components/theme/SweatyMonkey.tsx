import { MonkeyHead } from './MonkeyHead'

/** Le singe doré en plein dilemme : il transpire à grosses gouttes. */
export function SweatyMonkey({ className = '' }: { className?: string }) {
  return (
    <div aria-hidden className={`relative aspect-[12/11] ${className}`}>
      <MonkeyHead className="h-full w-full" />
      <svg viewBox="0 0 120 110" className="absolute inset-0 h-full w-full">
        {[[30, 20, 1], [88, 16, 1.2], [99, 36, 0.9], [20, 40, 0.8], [62, 10, 0.8]].map(([x, y, k], i) => (
          <path
            key={i}
            d="M0 -7 C4 -1 5 2 5 4 A5 5 0 0 1 -5 4 C-5 2 -4 -1 0 -7 Z"
            transform={`translate(${x} ${y}) scale(${k})`}
            fill="#a9dcff"
            stroke="#4b92c9"
            strokeWidth="1.2"
          />
        ))}
      </svg>
    </div>
  )
}
