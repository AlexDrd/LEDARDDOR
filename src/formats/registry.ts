import type { FormatDef, FormatId } from './types'
import { swapFace } from './swap-face/definition'

// Cast : FormatDef<C> est invariant en C ; le type reste sûr à la définition.
export const FORMATS: FormatDef<unknown>[] = [swapFace as unknown as FormatDef<unknown>]

export function getFormat(id: FormatId): FormatDef<unknown> {
  const f = FORMATS.find((x) => x.id === id)
  if (!f) throw new Error(`Format inconnu : ${id}`)
  return f
}
