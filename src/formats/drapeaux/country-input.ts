import { COUNTRIES, findCountry } from '@/lib/countries'
import { normalizeAnswer } from '@/lib/matching'

/** État du formulaire Drapeaux qui dépend du pays reconnu. */
export interface CountryInputState {
  /** code du pays appliqué, '' si aucun (drapeau personnalisé) */
  countryCode: string
  /** contenu du champ « Variantes acceptées » (une par ligne) */
  aliasText: string
  /** variantes remplies automatiquement (retirées si le pays change ou n'est plus reconnu) */
  autoAliases: string[]
  flagImage: string
  /** vrai si `flagImage` vient de l'import automatique (faux pour un drapeau choisi dans la zone d'image) */
  flagAuto: boolean
}

export interface CountryResolution {
  state: CountryInputState
  /** valeur du champ Pays : inchangée pendant la frappe, nom officiel à la validation si reconnu */
  text: string
  /** pays dont il faut importer le drapeau, sinon null */
  importCode: string | null
  /** vrai s'il faut abandonner un import en cours */
  cancelImport: boolean
}

const lines = (text: string) => text.split('\n').map((l) => l.trim()).filter(Boolean)

export function initialCountryState(initial?: { countryCode: string; aliases: string[]; flagImage: string }): CountryInputState {
  const code = initial?.countryCode ?? ''
  const country = code ? COUNTRIES.find((c) => c.code === code) : undefined
  const known = new Set(country ? [country.name, ...country.aliases].map(normalizeAnswer) : [])
  const aliases = initial?.aliases ?? []
  return {
    countryCode: code,
    aliasText: aliases.join('\n'),
    autoAliases: aliases.filter((a) => known.has(normalizeAnswer(a))),
    flagImage: initial?.flagImage ?? '',
    // Origine inconnue pour une question existante : un drapeau de pays reconnu est supposé importé.
    flagAuto: code !== '',
  }
}

/**
 * Applique la reconnaissance du pays (après une pause de frappe, ou à la validation avec `commit`).
 * Le champ n'est réécrit (nom officiel) qu'avec `commit`.
 */
export function resolveCountry(state: CountryInputState, text: string, { commit }: { commit: boolean }): CountryResolution {
  const found = findCountry(text)
  const auto = new Set(state.autoAliases)
  const manual = lines(state.aliasText).filter((l) => !auto.has(l))

  if (!found) {
    if (state.countryCode === '') return { state, text, importCode: null, cancelImport: false }
    return {
      state: {
        countryCode: '',
        aliasText: manual.join('\n'),
        autoAliases: [],
        flagImage: state.flagAuto ? '' : state.flagImage,
        flagAuto: false,
      },
      text,
      importCode: null,
      cancelImport: true,
    }
  }

  const nextText = commit ? found.name : text
  if (found.code === state.countryCode) return { state, text: nextText, importCode: null, cancelImport: false }

  const candidates = normalizeAnswer(text) === normalizeAnswer(found.name) ? found.aliases : [...found.aliases, found.name]
  const taken = new Set(manual.map(normalizeAnswer))
  const added = candidates.filter((a) => {
    const n = normalizeAnswer(a)
    if (taken.has(n)) return false
    taken.add(n)
    return true
  })
  return {
    state: {
      countryCode: found.code,
      aliasText: [...manual, ...added].join('\n'),
      autoAliases: added,
      flagImage: state.flagAuto ? '' : state.flagImage,
      flagAuto: false,
    },
    text: nextText,
    importCode: found.code,
    cancelImport: false,
  }
}

/** Pays enregistré : nom officiel si le texte est reconnu, texte tapé sinon. */
export function officialCountry(text: string): string {
  return findCountry(text)?.name ?? text.trim()
}

/** Variantes enregistrées : lignes nettoyées, sans doublon ni répétition du nom du pays. */
export function contentAliases(aliasText: string, country: string): string[] {
  const taken = new Set([normalizeAnswer(country)])
  return lines(aliasText).filter((a) => {
    const n = normalizeAnswer(a)
    if (taken.has(n)) return false
    taken.add(n)
    return true
  })
}
