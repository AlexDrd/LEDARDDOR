import { VOLUMES } from '@/lib/ambiance'

/** Volume en cinq crans ; la télé suit tout de suite, même pendant qu'un son joue. `what` : ce qu'on règle, pour les lecteurs d'écran. */
export function VolumeButtons({ what, volume, busy, onChange }: { what: string; volume: number; busy: boolean; onChange: (volume: number) => void }) {
  const at = VOLUMES.findIndex((v) => v >= volume)
  const step = (by: number, label: string, sign: string) => (
    <button
      type="button"
      aria-label={label}
      disabled={busy || VOLUMES[at + by] === undefined}
      onClick={() => onChange(VOLUMES[at + by])}
      className="h-11 w-14 rounded-xl border border-gold/50 text-2xl font-bold leading-none text-gold-light disabled:opacity-30 active:scale-95"
    >
      {sign}
    </button>
  )
  return (
    <div role="group" aria-label={`Volume : ${what}`} className="flex items-center justify-between gap-3 pb-2">
      {step(-1, `Baisser ${what}`, '−')}
      <span role="img" aria-label={`Volume ${volume} %`} className="flex flex-1 items-end justify-center gap-1.5">
        {VOLUMES.map((v, i) => <span key={v} className={`w-5 rounded-sm ${i <= at ? 'bg-gold' : 'bg-white/15'}`} style={{ height: `${10 + i * 5}px` }} />)}
      </span>
      {step(1, `Monter ${what}`, '+')}
    </div>
  )
}
