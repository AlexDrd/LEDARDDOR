'use client'

// Provisoire : remplacé par le vrai ScreenView (tâche 4) et EditorForm (tâche 5).
import type { EditorProps, ScreenViewProps } from '../types'

export function ScreenView({ view }: ScreenViewProps) {
  return <p data-format={view.format}>Format Comparaison en construction</p>
}
export function EditorForm({ themeId }: EditorProps) {
  return <p data-theme={themeId}>Format Comparaison en construction</p>
}
