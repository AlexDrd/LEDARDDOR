/**
 * Le jeu du raciste : pongistes à ajouter en plus du top 200 mondial et de ce que Wikidata trouve seul.
 * [nom tel qu'écrit sur Wikidata (anglais), code du pays pour lequel il ou elle joue].
 * Chaque entrée est vérifiée à la construction : retrouvée sur Wikidata, avec une photo, et
 * - `abroad` : née en Asie de l'Est (le plus souvent en Chine) ;
 * - `local` : d'origine asiatique mais née dans le pays pour lequel elle joue (le lieu de naissance doit correspondre).
 * Une entrée qui ne passe pas ces contrôles est écartée (et signalée dans le journal).
 */
export const PONGISTES_ABROAD: [string, string][] = [
  ['Liu Jia', 'at'], ['Chen Weixing', 'at'], ['Li Qiangbing', 'at'],
  ['Li Qian', 'pl'], ['Wang Zeng Yi', 'pl'], ['Xu Jie', 'pl'],
  ['Wu Jiaduo', 'de'], ['Shan Xiaona', 'de'], ['Han Ying', 'de'], ['Zhenqi Barthel', 'de'], ['Jie Schöpp', 'de'],
  ['Shen Yanfei', 'es'], ['He Zhiwen', 'es'],
  ['Li Fen', 'se'],
  ['Gao Jun', 'us'], ['Wang Chen', 'us'],
  ['Ni Xia Lian', 'lu'],
  ['Li Jiao', 'nl'], ['Li Jie', 'nl'],
  ['Yang Fen', 'cg'], ['Han Xing', 'cg'],
  ['Wu Xue', 'do'],
  ['Kou Lei', 'ua'],
  ['Tan Ruiwu', 'hr'], ['Tian Yuan', 'hr'],
  ['Xue Li', 'fr'], ['Yuan Jia Nan', 'fr'],
  ['Gui Lin', 'br'],
  ['Liu Song', 'ar'],
  ['Miao Miao', 'au'], ['Jian Fang Lay', 'au'], ['Liu Yangzi', 'au'],
  ['Zhang Mo', 'ca'], ['Eugene Wang', 'ca'],
  ['Fu Yu', 'pt'], ['Shao Jieni', 'pt'],
  ['Yang Xiaoxin', 'mc'],
  ['Fang Bo', 'kz'],
]

export const PONGISTES_LOCAL: [string, string][] = [
  ['Dang Qiu', 'de'], ['Yuan Wan', 'de'],
  ['Lily Zhang', 'us'], ['Amy Wang', 'us'],
  ['María Xiao', 'es'],
  ['Bruna Takahashi', 'br'], ['Giulia Takahashi', 'br'], ['Caroline Kumahara', 'br'],
]
