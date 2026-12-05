import type { ReactNode } from 'react'

/**
 * Scène de cérémonie : velours rouge, halo de projecteur et rideaux fins sur les bords
 * (environ 3 % de chaque côté, frange dorée en bas). Décor en CSS seul, rien d'animé.
 */
export function Stage({ children, className = '', drapes = 'thin', as = 'main' }: {
  children: ReactNode
  className?: string
  drapes?: 'thin' | 'wide' | 'none'
  as?: 'main' | 'div'
}) {
  const Tag = as
  const w = drapes === 'wide' ? 'w-[7%]' : 'w-[3%] min-w-3'
  return (
    <Tag className={`velvet-stage relative isolate overflow-hidden ${className}`}>
      {drapes !== 'none' ? (
        <>
          <Drape className={`left-0 ${w}`} />
          <Drape className={`right-0 ${w}`} />
        </>
      ) : null}
      {children}
    </Tag>
  )
}

function Drape({ className }: { className: string }) {
  return (
    <div aria-hidden className={`velvet-drape pointer-events-none absolute inset-y-0 -z-10 ${className}`}>
      <div className="absolute inset-x-0 bottom-0 h-3 bg-[repeating-linear-gradient(90deg,#c9a24b_0_3px,#7a5520_3px_6px)] opacity-90" />
    </div>
  )
}
