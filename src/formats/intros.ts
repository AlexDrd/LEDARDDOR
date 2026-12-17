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
    rule: 'Pour quel pays joue ce pongiste ? Tapez le pays : la première équipe qui trouve marque le point. Si personne ne trouve, son nom s’affiche en indice.',
  },
  drapeaux: {
    title: 'Drapeaux',
    tagline: 'Six drapeaux par tableau',
    rule: 'Trouvez le pays de chaque drapeau. La première équipe qui répond juste marque le point.',
  },
  comparaison: {
    title: 'Comparaison',
    tagline: 'Lequel des deux ?',
    rule: 'Pour chaque duel d’images, votez en équipe pour la bonne réponse avant la fin du temps.',
  },
  classement: {
    title: 'Classement',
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

/** Texte de l'écran d'annonce d'un jeu (variante de duel comprise). */
export function introText(format: FormatId, variant?: string): IntroText {
  return (format === 'duel' && variant ? DUEL_VARIANTS[variant] : undefined) ?? INTROS[format]
}
