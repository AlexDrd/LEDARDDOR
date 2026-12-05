/** « CÉRÉMONIE DU / LE DARD D'OR » gravé en or, avec filet et accroche facultative. */
export function Brand({ size = 'md', tagline }: { size?: 'sm' | 'md' | 'lg' | 'tv'; tagline?: string }) {
  const title = { sm: 'text-3xl', md: 'text-5xl', lg: 'text-6xl md:text-7xl', tv: 'text-8xl' }[size]
  const kicker = { sm: 'text-[0.6rem]', md: 'text-xs', lg: 'text-sm', tv: 'text-2xl' }[size]
  return (
    <div className="flex flex-col items-center gap-3 text-center">
      <p className={`${kicker} tracking-[0.35em] text-gold-light`}>CÉRÉMONIE DU</p>
      <h1 className={`gold-text font-display font-black leading-[0.95] ${title}`}>
        LE DARD
        <br />
        D&apos;OR
      </h1>
      <div className="gold-rule w-3/5" />
      {tagline ? <p className={`font-elegant italic text-gold-light ${size === 'tv' ? 'text-4xl' : 'text-lg'}`}>{tagline}</p> : null}
    </div>
  )
}
