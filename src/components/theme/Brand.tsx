/**
 * « CÉRÉMONIE DU / DARD D'OR » gravé en or, avec filet et accroche facultative.
 * `fluid` : tailles en em, qui suivent la taille de texte du parent (accueil adapté à l'écran).
 */
export function Brand({ size = 'md', tagline }: { size?: 'sm' | 'md' | 'fluid' | 'tv'; tagline?: string }) {
  const title = { sm: 'text-3xl', md: 'text-5xl', fluid: 'text-[length:min(4.4em,12vw)]', tv: 'text-8xl' }[size]
  const kicker = { sm: 'text-[0.6rem]', md: 'text-xs', fluid: 'text-[0.85em]', tv: 'text-2xl' }[size]
  const tag = { sm: 'text-lg', md: 'text-lg', fluid: 'text-[1.2em]', tv: 'text-4xl' }[size]
  return (
    <div className={`flex flex-col items-center text-center ${size === 'fluid' ? 'gap-[0.8em]' : 'gap-3'}`}>
      <p className={`${kicker} tracking-[0.35em] text-gold-light`}>CÉRÉMONIE DU</p>
      <h1 className={`gold-text whitespace-nowrap font-display font-black leading-none ${title}`}>DARD D&apos;OR</h1>
      <div className="gold-rule w-3/5" />
      {tagline ? <p className={`font-elegant italic text-gold-light ${tag}`}>{tagline}</p> : null}
    </div>
  )
}
