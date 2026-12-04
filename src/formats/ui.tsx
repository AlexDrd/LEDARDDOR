'use client'

import type { ComponentType } from 'react'
import type { EditorProps, FormatId, ScreenViewProps } from './types'
import { EditorForm as DrapeauxEditor } from './drapeaux/EditorForm'
import { ScreenView as DrapeauxScreen } from './drapeaux/ScreenView'
import { EditorForm as SwapFaceEditor } from './swap-face/EditorForm'
import { ScreenView as SwapFaceScreen } from './swap-face/ScreenView'

/** Composants d'interface par format (seul point d'import des composants de format). */
export const FORMAT_UI: Record<FormatId, { ScreenView: ComponentType<ScreenViewProps>; EditorForm: ComponentType<EditorProps> }> = {
  'swap-face': { ScreenView: SwapFaceScreen, EditorForm: SwapFaceEditor as ComponentType<EditorProps> },
  drapeaux: { ScreenView: DrapeauxScreen, EditorForm: DrapeauxEditor as ComponentType<EditorProps> },
}
