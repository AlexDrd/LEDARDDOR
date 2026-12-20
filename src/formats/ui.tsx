'use client'

import { useRouter } from 'next/navigation'
import { useState, type ComponentType } from 'react'
import type { GenerateRequest } from '@/server/generate'
import { GenerateBar } from './GenerateBar'
import { useLeaveGuard } from '@/client/use-leave-guard'
import type { EditorProps, FormatId, ScreenViewProps } from './types'
import { EditorForm as DrapeauxEditor } from './drapeaux/EditorForm'
import { ScreenView as DrapeauxScreen } from './drapeaux/ScreenView'
import { EditorForm as ComparaisonEditor } from './comparaison/EditorForm'
import { ScreenView as ComparaisonScreen } from './comparaison/ScreenView'
import { EditorForm as ClassementEditor } from './classement/EditorForm'
import { ScreenView as ClassementScreen } from './classement/ScreenView'
import { EditorForm as JustePrixEditor } from './juste-prix/EditorForm'
import { ScreenView as JustePrixScreen } from './juste-prix/ScreenView'
import { EditorForm as DuelEditor } from './duel/EditorForm'
import { ScreenView as DuelScreen } from './duel/ScreenView'
import { EditorForm as SwapFaceEditor } from './swap-face/EditorForm'
import { ScreenView as SwapFaceScreen } from './swap-face/ScreenView'
import { EditorForm as RacisteEditor } from './raciste/EditorForm'
import { ScreenView as RacisteScreen } from './raciste/ScreenView'
import { EditorForm as CrossfitEditor } from './crossfit/EditorForm'
import { ScreenView as CrossfitScreen } from './crossfit/ScreenView'

/**
 * Composants d'interface par format (seul point d'import des composants de format).
 * Fichier client : côté serveur, FORMAT_UI n'est qu'une référence client, ne jamais l'indexer
 * dans un composant serveur (utiliser FormatEditor).
 */
// Cast : EditorProps<C> est invariant en C (comme FormatDef dans registry.ts) ; le contenu est validé par le schéma.
export const FORMAT_UI: Record<FormatId, { ScreenView: ComponentType<ScreenViewProps>; EditorForm: ComponentType<EditorProps> }> = {
  'swap-face': { ScreenView: SwapFaceScreen, EditorForm: SwapFaceEditor as ComponentType<EditorProps> },
  drapeaux: { ScreenView: DrapeauxScreen, EditorForm: DrapeauxEditor as ComponentType<EditorProps> },
  comparaison: { ScreenView: ComparaisonScreen, EditorForm: ComparaisonEditor as ComponentType<EditorProps> },
  classement: { ScreenView: ClassementScreen, EditorForm: ClassementEditor as ComponentType<EditorProps> },
  'juste-prix': { ScreenView: JustePrixScreen, EditorForm: JustePrixEditor as ComponentType<EditorProps> },
  duel: { ScreenView: DuelScreen, EditorForm: DuelEditor as ComponentType<EditorProps> },
  raciste: { ScreenView: RacisteScreen, EditorForm: RacisteEditor as ComponentType<EditorProps> },
  crossfit: { ScreenView: CrossfitScreen, EditorForm: CrossfitEditor as ComponentType<EditorProps> },
}

/**
 * Formulaire d'édition du format donné ; utilisable depuis un composant serveur (props sérialisables).
 * « Générer » remonte le formulaire avec le contenu généré (clé incrémentée) : son état repart de là.
 */
export function FormatEditor(props: EditorProps & { format: FormatId }) {
  // Les pages visitées restent montées (cacheComponents → <Activity>) : sans clé, « Nouvelle question »
  // rouvrirait le brouillon précédent. `bfcacheId` change à chaque nouvelle navigation, pas au retour arrière.
  const { bfcacheId } = useRouter()
  return <FormatEditorBody key={`${bfcacheId}:${props.format}:${props.themeId}:${props.questionId ?? 'new'}`} {...props} />
}

function FormatEditorBody({ format, ...props }: EditorProps & { format: FormatId }) {
  const [generated, setGenerated] = useState<{ n: number; content: unknown; origin: GenerateRequest } | null>(null)
  // Modifiée dès une frappe, un choix ou un clic dans le formulaire (↻, photo…) : quitter par un lien demande confirmation.
  // Enregistrer navigue par le code (router.push) : pas de confirmation.
  const [dirty, setDirty] = useState(false)
  useLeaveGuard(dirty)
  const touch = () => { if (!dirty) setDirty(true) }
  const ui = FORMAT_UI[format]
  if (!ui) return null
  const { EditorForm } = ui
  function onContent(content: unknown, origin: GenerateRequest) {
    if ((props.initial !== undefined || generated) && !window.confirm('Remplacer le contenu actuel par une génération ?')) return
    setGenerated((g) => ({ n: (g?.n ?? 0) + 1, content, origin }))
    touch()
  }
  return (
    <div className="flex flex-col gap-8">
      <GenerateBar format={format} onContent={onContent} />
      <div onInputCapture={touch} onChangeCapture={touch}
        onClickCapture={(e) => { if ((e.target as Element).closest('button[type="button"]')) touch() }}>
        {generated
          ? <EditorForm key={generated.n} {...props} initial={generated.content} origin={generated.origin} />
          : <EditorForm {...props} />}
      </div>
    </div>
  )
}
