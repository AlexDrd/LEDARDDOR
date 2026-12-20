import { describe, expect, it } from 'vitest'
import { areaFromDrag, areaPixels, dragArea, softScale } from '@/formats/crossfit/crop'
import { crossfit, type CrossfitContent, type CrossfitPhoto } from '@/formats/crossfit/definition'
import { themeFormat, themeFormats } from '@/formats/registry'
import { previewGame } from '@/server/preview'
import { buildMetas } from '@/server/projection'

const photo = (n: number, answer: 'A' | 'B'): CrossfitPhoto => ({
  photo: `entiere${n}.jpg`, ratio: 1.5, crop: { x: 10, y: 20, w: 20, h: 40 }, zoom: `zoom${n}.jpg`, answer, caption: `Chute ${n}`,
})
const c: CrossfitContent = { photos: [photo(1, 'A'), photo(2, 'B'), photo(3, 'A')], seconds: 20, note: 'secret' }

describe('format CrossFit ou gang bang', () => {
  it('schéma : 1 à 10 photos, zone dans la photo, réponse et temps valides', () => {
    const ok = (o: object) => crossfit.schema.safeParse({ ...c, ...o }).success
    const okPhoto = (o: object) => ok({ photos: [{ ...photo(1, 'A'), ...o }] })
    expect(ok({})).toBe(true)
    expect(ok({ photos: [] })).toBe(false)
    expect(ok({ photos: Array(11).fill(photo(1, 'A')) })).toBe(false)
    expect(ok({ seconds: 4 })).toBe(false)
    expect(okPhoto({ crop: { x: 90, y: 0, w: 20, h: 20 } })).toBe(false)
    expect(okPhoto({ crop: { x: 0, y: 0, w: 0, h: 20 } })).toBe(false)
    expect(okPhoto({ answer: 'C' })).toBe(false)
    expect(okPhoto({ zoom: '' })).toBe(false)
  })
  it('pendant le vote : le morceau seul, ni photo entière, ni réponse, ni chute', () => {
    expect(crossfit.publicView(c, 2)).toEqual({
      a: { name: 'CrossFit' }, b: { name: 'Gang bang' }, photoIndex: 1, photoCount: 3, zoom: 'zoom2.jpg', zoomRatio: 0.75,
    })
  })
  it('à la révélation : la photo en cours entière, sa réponse et sa chute, jamais la note ni les photos suivantes', () => {
    const v = crossfit.publicView(c, 3)
    expect(v).toMatchObject({ photo: 'entiere2.jpg', ratio: 1.5, crop: c.photos[1].crop, winner: 'B', caption: 'Chute 2' })
    expect(JSON.stringify(v)).not.toMatch(/secret|entiere3|zoom3/)
  })
  it('zoom dégradé : la révélation montre toujours la photo d’origine', () => {
    const soft: CrossfitContent = { ...c, photos: [{ ...photo(1, 'A'), quality: 'basse' }] }
    expect(crossfit.schema.parse(soft)).toEqual(soft)
    expect(crossfit.publicView(soft, 1)).toMatchObject({ zoom: 'zoom1.jpg', photo: 'entiere1.jpg' })
    // Questions réglées avant : l’ancienne copie abîmée est ignorée.
    expect(crossfit.schema.parse({ ...c, photos: [{ ...soft.photos[0], softPhoto: 'abimee.jpg' }] })).toEqual(soft)
    expect(crossfit.schema.safeParse({ ...c, photos: [{ ...photo(1, 'A'), quality: 'affreuse' }] }).success).toBe(false)
  })
  it('une manche par photo, vote dès la première étape', () => {
    const t = crossfit.team!
    expect([t.score(c, 0, 'A'), t.score(c, 1, 'A'), t.score(c, 1, 'B')]).toEqual([1, 0, 1])
    expect([t.isValid(c, 0, 'B'), t.isValid(c, 0, 'x')]).toEqual([true, false])
    const [meta] = buildMetas([{ id: 'i', position: 0, kind: 'question', label: null, question: { id: 'q', format: 'crossfit', content: c, points: 1 } }])
    expect(meta).toMatchObject({ steps: 6, team: { rounds: [{ openStep: 0, revealStep: 1 }, { openStep: 2, revealStep: 3 }, { openStep: 4, revealStep: 5 }], seconds: 20 } })
  })
  it('télécommande et listes', () => {
    expect(crossfit.hostView(c, 3)).toEqual({ answer: 'Photo 2/3 : Gang bang', notes: 'Chute 2 — secret' })
    expect(crossfit.summary(c)).toBe('3 photos (CrossFit, Gang bang, CrossFit)')
    expect(crossfit.summary({ ...c, photos: [c.photos[1]] })).toBe('Gang bang (Chute 2)')
  })
  it('se joue en entier : chaque photo a son vote et ses points', async () => {
    const play = async (...types: ('next' | 'teamAnswers')[]) =>
      (await previewGame({ format: 'crossfit', content: c, points: 2, actions: types.map((type) => ({ type })) })).snapshot
    // Annonce en deux temps : la catégorie surprise, puis le jeu.
    expect((await play()).current).toMatchObject({ kind: 'intro', step: 0, steps: 2, intro: { format: 'crossfit', surprise: true } })
    const vote = await play('next', 'next')
    expect(vote.current).toMatchObject({ kind: 'question', step: 0, view: { data: { photoIndex: 0 } }, round: { status: 'open', team: { auto: true } } })
    // Réponse affichée toute seule à la fin du chrono.
    expect(vote.current?.round?.team?.revealAt).toBeGreaterThanOrEqual(vote.current!.round!.team!.deadline!)
    const second = await play('next', 'next', 'teamAnswers', 'next', 'next')
    expect(second.current).toMatchObject({ step: 2, view: { data: { photoIndex: 1 } }, round: { status: 'open', team: { results: null, answered: [] } } })
    const votes = (await play('next', 'next', 'teamAnswers', 'next')).current!.round!.team!.results!
    expect(votes.every((r) => r.answer === 'A' || r.answer === 'B')).toBe(true)
  })
  it('le thème « SURPRISE DU CHEF » range les deux jeux surprise', () => {
    expect(themeFormats('surprise du chef')?.map((f) => f.id)).toEqual(['raciste', 'crossfit'])
    expect(themeFormats('Drapeaux')?.map((f) => f.id)).toEqual(['drapeaux'])
    expect(themeFormats('Tremendous')).toBeNull()
  })
  it('est reconnu par son nom de thème', () => expect(themeFormat('Crossfit ou gang bang ?')?.id).toBe('crossfit'))
})

describe('cadre tracé sur la photo', () => {
  const box = { left: 100, top: 50, width: 400, height: 200 }
  it('dans tous les sens, borné à la photo', () => {
    expect(areaFromDrag(box, { x: 300, y: 150 }, { x: 200, y: 100 })).toEqual({ x: 25, y: 25, w: 25, h: 25 })
    expect(areaFromDrag(box, { x: 300, y: 150 }, { x: 900, y: 900 })).toEqual({ x: 50, y: 50, w: 50, h: 50 })
  })
  it('un simple clic ne change rien', () => expect(areaFromDrag(box, { x: 300, y: 150 }, { x: 303, y: 152 })).toBeNull())
  it('se déplace sans sortir de la photo ni changer de taille', () => {
    const a = { x: 10, y: 20, w: 30, h: 40 }
    expect(dragArea(a, 'move', 5, -5)).toEqual({ x: 15, y: 15, w: 30, h: 40 })
    expect(dragArea(a, 'move', 500, 500)).toEqual({ x: 70, y: 60, w: 30, h: 40 })
  })
  it('un coin tiré laisse le coin opposé en place, sans se retourner', () => {
    const a = { x: 10, y: 20, w: 30, h: 40 }
    expect(dragArea(a, 'se', 10, 10)).toEqual({ x: 10, y: 20, w: 40, h: 50 })
    expect(dragArea(a, 'nw', -50, 10)).toEqual({ x: 0, y: 30, w: 40, h: 30 })
    expect(dragArea(a, 'ne', -90, 0)).toEqual({ x: 10, y: 20, w: 4, h: 40 })
    expect(dragArea(a, 'sw', 5, 500)).toEqual({ x: 15, y: 20, w: 25, h: 80 })
  })
  it('dégradée : le zoom rétrécit, jamais d’agrandissement, originale inchangée', () => {
    expect(softScale(480, undefined)).toBe(1)
    expect(softScale(480, 'moyenne')).toBe(0.5)
    expect(softScale(520, 'basse')).toBe(0.25)
    expect(softScale(100, 'basse')).toBe(1)
  })
  it('en pixels de la photo', () => expect(areaPixels(1200, 675, { x: 25, y: 20, w: 50, h: 40 })).toEqual({ left: 300, top: 135, width: 600, height: 270 }))
})
