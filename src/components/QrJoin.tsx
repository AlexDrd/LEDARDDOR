'use client'

import QRCode from 'qrcode'
import { useEffect, useState } from 'react'

export function QrJoin({ url, size = 360 }: { url: string; size?: number }) {
  const [src, setSrc] = useState<string | null>(null)
  useEffect(() => {
    let alive = true
    QRCode.toDataURL(url, { width: size, margin: 2, color: { dark: '#2B0710', light: '#FFFFFF' } })
      .then((d) => { if (alive) setSrc(d) })
      .catch(() => { if (alive) setSrc(null) })
    return () => { alive = false }
  }, [url, size])
  return (
    <div className="rounded-3xl bg-[#FFFDF6] p-2 shadow-[0_0_0_4px_#C9A24B,0_0_30px_rgba(201,162,75,0.35)]" style={{ width: size, height: size }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {src ? <img src={src} alt={`QR code pour rejoindre : ${url}`} width={size} height={size} /> : null}
    </div>
  )
}
