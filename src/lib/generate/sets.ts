/** Sujets de classement et de comparaison générables (listes partagées par l'atelier et le serveur). */
export const RANKING_SETS = [
  { id: 'poids-wtf', label: 'WTF — poids : animaux contre machines et objets' },
  { id: 'vitesses', label: 'WTF — vitesses : animaux, humains, machines' },
  { id: 'hauteurs', label: 'Records de hauteur et d’altitude' },
  { id: 'profondeurs', label: 'Records de profondeur' },
  { id: 'longevite', label: 'Records de longévité' },
  { id: 'pays-population', label: 'Pays — population' },
  { id: 'pays-superficie', label: 'Pays — superficie' },
  { id: 'montagnes', label: 'Montagnes — altitude' },
  { id: 'prix', label: 'Prix (objets du Juste Prix)' },
  { id: 'animaux-poids', label: 'Animaux — poids' },
  { id: 'monuments-hauteur', label: 'Monuments — hauteur' },
  { id: 'fictifs-taille', label: 'Personnages fictifs — taille' },
  { id: 'nourriture-dates', label: 'Nourriture — date de création' },
] as const
export type RankingSet = (typeof RANKING_SETS)[number]['id']
export const RANKING_SET_IDS = RANKING_SETS.map((s) => s.id) as [RankingSet, ...RankingSet[]]

export const PAIR_SETS = [
  { id: 'hauteurs', label: 'Tailles : monuments, personnages et vaisseaux de fiction, géants réels' },
  { id: 'poids', label: 'Poids (animaux)' },
  { id: 'poids-wtf', label: 'WTF — poids : animaux contre machines et objets' },
  { id: 'vitesses', label: 'WTF — vitesses : animaux, humains, machines' },
  { id: 'population', label: 'Population des pays' },
  { id: 'prix', label: 'Prix (objets du Juste Prix)' },
] as const
export type PairSet = (typeof PAIR_SETS)[number]['id']
export const PAIR_SET_IDS = PAIR_SETS.map((s) => s.id) as [PairSet, ...PairSet[]]

/** Écarts entre les valeurs d'un classement généré. */
export const SPREADS = [
  { id: 'surprise', label: 'Surprise : tantôt serrés, tantôt très éloignés' },
  { id: 'serre', label: 'Serrés : valeurs proches, pour piéger' },
  { id: 'large', label: 'Très éloignés : des ordres de grandeur d’écart' },
] as const

/** Nombre d'éléments d'un classement généré : 8 remplissent l'écran (2 colonnes de 4). */
export const RANKING_COUNT = 8
