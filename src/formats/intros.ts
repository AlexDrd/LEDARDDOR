import type { FormatId } from './types'

export interface IntroText {
  /** Nom du jeu, en très grand. */
  title: string
  /** Accroche, en italique. */
  tagline: string
  /** La règle en une phrase, lisible de loin. */
  rule: string
}

const INTROS: Record<FormatId, IntroText> = {
  'swap-face': {
    title: 'Swap Face',
    tagline: 'Deux célébrités, un seul visage',
    rule: 'Donnez le prénom de l’une suivi du nom de l’autre. La première équipe qui trouve marque le point.',
  },
  raciste: {
    title: 'Le jeu du raciste',
    tagline: 'Trois têtes par tableau',
    rule: 'Pour quel pays joue ce pongiste ? Tapez le pays ou la nationalité : la première équipe qui trouve marque le point. Son nom est affiché avec sa photo.',
  },
  crossfit: {
    title: 'CROSSFIT OU GANG BANG ?',
    tagline: 'Tout est une question de cadrage',
    rule: 'Des photos en gros plan : CrossFit ou gang bang ? Votez en équipe, puis on dézoome.',
  },
  drapeaux: {
    title: 'DRAPEAUX DU MONDE',
    tagline: 'Six drapeaux par tableau',
    rule: 'Trouvez le pays de chaque drapeau. La première équipe qui répond juste marque le point.',
  },
  comparaison: {
    title: 'LA TAILLE, ÇA COMPTE ?',
    tagline: 'Lequel des deux ?',
    rule: 'Pour chaque duel d’images, votez en équipe pour la bonne réponse avant la fin du temps.',
  },
  classement: {
    title: 'RANK MOI ÇA',
    tagline: 'Remettez tout dans l’ordre',
    rule: 'Classez les éléments en équipe : chaque élément bien placé rapporte des points.',
  },
  'juste-prix': {
    title: 'Le Juste Prix',
    tagline: 'Combien ça coûte, tout ça ?',
    rule: 'Chaque équipe propose un prix total à son tour : c’est plus, ou c’est moins ?',
  },
  duel: {
    title: 'Le Duel',
    tagline: 'Que le meilleur gagne',
    rule: 'Chaque erreur coûte une vie. La dernière équipe en vie remporte le duel.',
  },
}

const DUEL_VARIANTS: Record<string, IntroText> = {
  orthographe: {
    title: 'Duel d’orthographe',
    tagline: 'Pas une faute !',
    rule: 'Épelez le mot à tour de rôle : chaque faute coûte une vie. La dernière équipe en vie gagne.',
  },
  calcul: {
    title: 'Calcul mental',
    tagline: 'Le plus rapide gagne',
    rule: 'Le calcul s’affiche : la première équipe qui donne le bon résultat marque un point. La première à atteindre le score annoncé gagne le duel !',
  },
  visages: {
    title: 'Duel de visages',
    tagline: 'Qui est-ce ?',
    rule: 'Nommez les visages à tour de rôle : chaque erreur coûte une vie. La dernière équipe en vie gagne.',
  },
}

/** « Surprise du chef » : ces jeux-là ne sont jamais nommés d'avance. Aussi le nom du thème qui les range dans l'atelier. */
export const SURPRISE_THEME = 'SURPRISE DU CHEF'
export const SURPRISE_GAMES: readonly FormatId[] = ['raciste', 'crossfit']
export const isSurprise = (format: FormatId): boolean => SURPRISE_GAMES.includes(format)
export const SURPRISE: IntroText = {
  title: 'SURPRISE DU CHEF',
  tagline: 'Personne ne sait ce qui arrive',
  rule: 'Fais monter le suspense : « Suivant » dévoile le jeu.',
}
/** Nom d'un jeu tant qu'il n'est pas arrivé (programme de la soirée, bonus gardés). */
export const gameTitle = (format: FormatId, variant?: string): string => (isSurprise(format) ? SURPRISE.title : introText(format, variant).title)
/** Texte de l'annonce d'un jeu à l'étape `step` : un jeu surprise n'est dévoilé qu'à la deuxième. */
export const announcement = (intro: { format: FormatId; variant?: string; surprise?: boolean }, step: number): IntroText =>
  (intro.surprise && step === 0 ? SURPRISE : introText(intro.format, intro.variant))

/** La roue des jokers, présentée avec les jeux au programme de la soirée. */
export const WHEEL_TITLE = 'La Roue de la Fortune'

/** Un titre de quiz qui commence par « Au programme » devient la présentation des jeux (la suite du texte est remplacée par la vraie liste). */
export const PROGRAMME_LABEL = 'Au programme'
export const isProgramme = (label: string | null | undefined): boolean => /^\s*au programme(?![\p{L}\p{N}])/iu.test(label ?? '')

/** Texte de l'écran d'annonce d'un jeu (variante de duel comprise). */
export function introText(format: FormatId, variant?: string): IntroText {
  return (format === 'duel' && variant ? DUEL_VARIANTS[variant] : undefined) ?? INTROS[format]
}
