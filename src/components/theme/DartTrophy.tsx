import { useId } from 'react'

/** Le Dard d'Or en SVG (dard doré planté sur un socle), pour les écrans sans 3D. */
export function DartTrophy({ className = '', glow = true }: { className?: string; glow?: boolean }) {
  const id = useId().replace(/:/g, '')
  const h = `h${id}`
  const v = `v${id}`
  return (
    <svg
      viewBox="0 0 100 260"
      aria-hidden
      className={className}
      style={glow ? { filter: 'drop-shadow(0 0 14px rgba(255,210,120,0.45))' } : undefined}
    >
      <defs>
        <linearGradient id={h} x1="0" x2="1">
          <stop offset="0" stopColor="#7a5520" />
          <stop offset=".35" stopColor="#f1c95b" />
          <stop offset=".55" stopColor="#fff3c4" />
          <stop offset=".8" stopColor="#b8864b" />
          <stop offset="1" stopColor="#5c3f15" />
        </linearGradient>
        <linearGradient id={v} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#fff3c4" />
          <stop offset=".5" stopColor="#d8a94e" />
          <stop offset="1" stopColor="#6e4b1b" />
        </linearGradient>
      </defs>
      <path d="M50 18 L28 2 L30 46 L50 60 Z" fill={`url(#${v})`} />
      <path d="M50 18 L72 2 L70 46 L50 60 Z" fill={`url(#${h})`} />
      <rect x="46.5" y="40" width="7" height="50" fill={`url(#${h})`} />
      <rect x="40" y="88" width="20" height="58" rx="6" fill={`url(#${h})`} />
      <g stroke="#7a5520" strokeWidth="1.4" opacity=".7">
        <line x1="40" y1="100" x2="60" y2="100" />
        <line x1="40" y1="108" x2="60" y2="108" />
        <line x1="40" y1="116" x2="60" y2="116" />
        <line x1="40" y1="124" x2="60" y2="124" />
      </g>
      <path d="M44 146 L56 146 L50 196 Z" fill={`url(#${h})`} />
      <ellipse cx="50" cy="200" rx="22" ry="5" fill="#3a2a12" />
      <path d="M26 202 L74 202 L82 232 L18 232 Z" fill={`url(#${h})`} />
      <rect x="10" y="232" width="80" height="20" rx="3" fill="#1b1308" />
      <rect x="10" y="232" width="80" height="3" fill={`url(#${h})`} />
    </svg>
  )
}
