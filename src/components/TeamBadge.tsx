export function TeamBadge({ name, color, detail }: { name: string; color: string; detail?: string }) {
  return (
    <span
      className="inline-flex items-center gap-2 rounded-full px-4 py-2 text-lg font-bold text-white"
      style={{ backgroundColor: color }}
    >
      {name}
      {detail ? <span className="text-sm font-medium opacity-90">{detail}</span> : null}
    </span>
  )
}
