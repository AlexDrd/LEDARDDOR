import { useId } from 'react'

/** Tête du singe gêné en or (petit logo des écrans sans 3D) : regard en coin, bouche plate. */
export function MonkeyHead({ className = '' }: { className?: string }) {
  const id = useId().replace(/:/g, '')
  const fur = `fur${id}`
  const face = `face${id}`
  return (
    <svg viewBox="0 0 120 110" aria-hidden className={className}>
      <defs>
        <radialGradient id={fur} cx="40%" cy="30%" r="75%">
          <stop offset="0%" stopColor="#fff3c4" />
          <stop offset="45%" stopColor="#f1c95b" />
          <stop offset="100%" stopColor="#8a6224" />
        </radialGradient>
        <radialGradient id={face} cx="45%" cy="35%" r="70%">
          <stop offset="0%" stopColor="#fbe0c8" />
          <stop offset="100%" stopColor="#c98a62" />
        </radialGradient>
      </defs>
      {/* Oreilles */}
      <ellipse cx="12" cy="56" rx="11" ry="14" fill={`url(#${face})`} stroke="#8a6224" strokeWidth="2" />
      <ellipse cx="108" cy="56" rx="11" ry="14" fill={`url(#${face})`} stroke="#8a6224" strokeWidth="2" />
      {/* Fourrure */}
      <circle cx="60" cy="55" r="46" fill={`url(#${fur})`} />
      {/* Visage : tour des yeux et museau */}
      <ellipse cx="45" cy="50" rx="17" ry="19" fill={`url(#${face})`} />
      <ellipse cx="75" cy="50" rx="17" ry="19" fill={`url(#${face})`} />
      <ellipse cx="60" cy="74" rx="28" ry="19" fill={`url(#${face})`} />
      {/* Yeux en émail, pupilles en coin */}
      <ellipse cx="45" cy="50" rx="10" ry="11" fill="#faf6ee" />
      <ellipse cx="75" cy="50" rx="10" ry="11" fill="#faf6ee" />
      <circle cx="40" cy="50" r="4" fill="#1a0f0a" />
      <circle cx="70" cy="50" r="4" fill="#1a0f0a" />
      {/* Nez et bouche plate */}
      <ellipse cx="61" cy="66" rx="6" ry="4.5" fill="#1a0f0a" />
      <path d="M50 82 L71 81" stroke="#1a0f0a" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  )
}
