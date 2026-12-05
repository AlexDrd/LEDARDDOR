import Link from 'next/link'

export default function Home() {
  return (
    <main className="flex flex-1 flex-col items-center justify-center gap-8 p-8">
      <h1 className="text-4xl font-bold">Le Dard d&apos;Or</h1>
      <Link href="/jouer" className="w-full max-w-sm rounded-2xl bg-[#B8864B] px-10 py-5 text-center text-2xl font-bold text-[#1F2F3A]">
        Rejoindre une partie
      </Link>
      <Link href="/animer" className="w-full max-w-sm rounded-2xl border-2 border-[#B8864B] px-10 py-4 text-center text-xl font-bold">
        Animer
      </Link>
    </main>
  )
}
