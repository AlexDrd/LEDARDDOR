import { isAvatarFile } from './avatars'

/** Catégories d'emojis, dans l'ordre où les joueurs les voient. */
export const AVATAR_GROUPS = [
  { id: 'pepe', label: 'Pepe', icon: '🐸' },
  { id: 'chats', label: 'Chats', icon: '🐱' },
  { id: 'doges', label: 'Doges', icon: '🐶' },
  { id: 'pandas', label: 'Pandas', icon: '🐼' },
  { id: 'tetes', label: 'Têtes', icon: '😂' },
  { id: 'animes', label: 'Dessins', icon: '⚡' },
  { id: 'memes', label: 'Mèmes', icon: '🤪' },
  { id: 'classiques', label: 'Emojis', icon: '🦄' },
] as const
export type AvatarGroupId = (typeof AVATAR_GROUPS)[number]['id']

/** Ceux dont le nom ne dit pas la catégorie, ou la dit mal (noms de fichiers en ligne, sans extension). */
const BY_NAME: Partial<Record<AvatarGroupId, string>> = {
  pepe: 'kingcrypto poggerstoned',
  chats: 'bingustired boredwaiting catscream chatcheh nyancatto evs-02catrageuwu 3-catshotanimated r-hugs-cat poggers.gif',
  tetes: 'achuulul batman-scared dslulsteveo em-heheboy hehe hehe-girl hermionepog jbf-actingsusnotmeowo jesus jesus-is-watching jesusapproves jesuskneeling kantehappy keanuthanks lul mexican-haha-closer nb-indianpog omegalul pepestangachihyper pogchamp poggers.webp pogoff pogtasty red-milos-fdk the-rock therocksuseye whentherockissus woman-yelling-at-cat-meme',
  animes: '6231spongebobcry amongus-party anime-goku blobdance hanyacheer hehemwahaha lookinsus mario-scream sublobbleheadderpysquirtle valorantsova-pokerface wtf-naruto zorrohaha',
}
const NAMED = new Map(Object.entries(BY_NAME).flatMap(([group, names]) => names.split(' ').map((n) => [n, group as AvatarGroupId] as const)))

/** Sinon, un mot du nom : un emoji ajouté plus tard se range tout seul s'il est bien nommé. */
const BY_WORD: [RegExp, AvatarGroupId][] = [
  [/pepe|peepo/, 'pepe'],
  [/panda|panpan/, 'pandas'],
  [/doge|cheems|shiba/, 'doges'],
  [/pika|poke/, 'animes'],
  [/cat(?!ch)|kitt|chat/, 'chats'],
]

/** Catégorie d'un emoji ; inconnu : dans les mèmes. */
export function avatarGroup(id: string): AvatarGroupId {
  if (!isAvatarFile(id)) return 'classiques'
  return NAMED.get(id) ?? NAMED.get(id.replace(/\.[a-z]+$/, '')) ?? BY_WORD.find(([word]) => word.test(id))?.[1] ?? 'memes'
}

/** Idées de réactions pour la télé, de la plus attendue à la plus bête (noms sans extension : celles qui manquent sont sautées). */
const REACTION_IDEAS = [
  'pepe-rire', 'omegalul', 'mexican-haha-closer', 'dogelaugh', 'troll-smile',
  'peperage', 'panda-rage', 'woman-yelling-at-cat-meme', 'pepecry', '6231spongebobcry',
  'pikatchupog', 'hermionepog', 'doge-choc', 'catscream', 'mario-scream',
  'panda-popcorn-animated', 'foxstaresuspicious', 'whentherockissus', 'pokemon-panic', 'hamsterscared',
  'pandano', 'pepe-puke', 'doge-bonk', 'jesusapproves', 'pepesalute',
  'partycattovibe', 'cat-dead', 'wtf-naruto', 'pepe-sheesh', 'keanuthanks',
]
export const reactionIdeas = (offered: readonly string[]): string[] =>
  REACTION_IDEAS.flatMap((name) => offered.find((id) => isAvatarFile(id) && id.replace(/\.[a-z]+$/, '') === name) ?? [])

/** Emojis rangés par catégorie (les catégories vides sont absentes). */
export function groupAvatars(ids: readonly string[]): { id: AvatarGroupId; label: string; icon: string; avatars: string[] }[] {
  return AVATAR_GROUPS.map((g) => ({ ...g, avatars: ids.filter((id) => avatarGroup(id) === g.id) })).filter((g) => g.avatars.length > 0)
}
