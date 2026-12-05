import { Cinzel, Playfair_Display } from 'next/font/google'
import Link from 'next/link'
import { TrophyScene } from '@/components/TrophyScene'

const cinzel = Cinzel({ subsets: ['latin'], weight: ['700', '900'] })
const playfair = Playfair_Display({ subsets: ['latin'], style: ['italic'], weight: ['500'] })

const goldText = 'bg-[linear-gradient(180deg,#fff3c4_0%,#f1c95b_38%,#c9a24b_62%,#7a5520_100%)] bg-clip-text text-transparent'

export default function Home() {
  return (
    <main className="relative flex min-h-dvh flex-1 flex-col overflow-hidden bg-[radial-gradient(ellipse_at_50%_35%,#6a1426_0%,#4A0E1C_45%,#2B0710_100%)] text-[#F4E6CC]">
      {/* Rideaux de velours sur les bords et halo du projecteur (CSS seul) */}
      <div aria-hidden className="pointer-events-none absolute inset-y-0 left-0 w-[7%] bg-[repeating-linear-gradient(90deg,#3d0610_0_9px,#7e1120_9px_18px)] shadow-[inset_0_0_22px_#000]" />
      <div aria-hidden className="pointer-events-none absolute inset-y-0 right-0 w-[7%] bg-[repeating-linear-gradient(90deg,#3d0610_0_9px,#7e1120_9px_18px)] shadow-[inset_0_0_22px_#000]" />
      <div aria-hidden className="pointer-events-none absolute inset-0 bg-[radial-gradient(ellipse_at_50%_-5%,rgba(255,226,160,0.28),transparent_55%)]" />

      <div className="relative z-10 mx-auto flex w-full max-w-5xl flex-1 flex-col items-center justify-center gap-2 px-[9%] py-8 md:flex-row md:gap-10">
        <TrophyScene className="h-[44vh] w-full max-w-md md:h-[70vh] md:flex-1" />

        <div className="flex w-full max-w-sm flex-col items-center gap-5 text-center md:flex-1">
          <p className="text-xs tracking-[0.35em] text-[#e8c77a]">CÉRÉMONIE DU</p>
          <h1 className={`${cinzel.className} ${goldText} -mt-3 text-5xl font-black leading-none md:text-6xl`}>
            LE DARD
            <br />
            D&apos;OR
          </h1>
          <div className="h-px w-3/5 bg-[linear-gradient(90deg,transparent,#C9A24B,transparent)]" />
          <p className={`${playfair.className} text-lg italic text-[#e8c77a]`}>« Le quiz le plus prestigieux de la soirée »</p>
          <Link
            href="/jouer"
            className="mt-2 w-full rounded-full bg-[linear-gradient(180deg,#f1d27a,#C9A24B_55%,#9c7630)] px-8 py-4 text-xl font-bold uppercase tracking-[0.12em] text-[#2B0710] shadow-[0_4px_18px_rgba(201,162,75,0.35)] active:brightness-90"
          >
            Rejoindre
          </Link>
          <Link href="/animer" className="text-base text-[#F4E6CC]/80 underline-offset-4 hover:underline">
            Animer une partie
          </Link>
        </div>
      </div>
    </main>
  )
}
