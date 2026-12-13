/**
 * Le jeu du raciste ne garde que le top 100 mondial actuel. Ici : joueurs du classement d'origine asiatique
 * mais nés dans le pays pour lequel ils jouent (pièges aussi), que la date de naissance seule ne révèle pas.
 * [nom tel qu'écrit sur Wikidata (anglais), code du pays pour lequel il ou elle joue] ; vérifié à la construction
 * (lieu de naissance = pays de jeu), sinon écarté et signalé dans le journal.
 */
export const PONGISTES_LOCAL: [string, string][] = [
  ['Dang Qiu', 'de'], ['Yuan Wan', 'de'],
  ['Lily Zhang', 'us'], ['Amy Wang', 'us'],
  ['María Xiao', 'es'],
  ['Bruna Takahashi', 'br'], ['Giulia Takahashi', 'br'], ['Caroline Kumahara', 'br'],
]

