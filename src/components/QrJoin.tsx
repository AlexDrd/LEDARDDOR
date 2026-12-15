'use client'

import QRCode from 'qrcode'
import { useEffect, useState } from 'react'

/** `fluid` : le QR prend la largeur de son parent (carré), `size` ne fixe plus que la définition de l'image. */
export function QrJoin({ url, size = 360, fluid = false }: { url: string; size?: number; fluid?: boolean }) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    QRCode.toDataURL(url, { width: size, margin: 2, color: { dark: '#2B0710', light: '#FFFFFF' } })
      .then((d) => { if (alive) setSrc(d) })
      .catch(() => { if (alive) setSrc(null) })
    return () => { alive = false }
  }, [url, size])
  return (
    <div
      className={`rounded-3xl bg-[#FFFDF6] p-2 shadow-[0_0_0_4px_#C9A24B,0_0_30px_rgba(201,162,75,0.35)] ${fluid ? 'aspect-square w-full' : ''}`}
      style={fluid ? undefined : { width: size, height: size }}
    >
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt={`QR code pour rejoindre : ${url}`} width={size} height={size} className={fluid ? 'h-full w-full' : undefined} /> : null}
    </div>
  )
}
