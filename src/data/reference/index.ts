import type { RefAnimal, RefDatasets, RefFictional, RefMonument, RefPerson, RefPongiste, RefPrice, RefRecord, RefWord } from './types'
import people from './people.json'
import animals from './animals.json'
import monuments from './monuments.json'
import fictional from './fictional.json'
import words from './words.json'
import prices from './prices.json'
import records from './records.json'
import pongistes from './pongistes.json'

/**
 * Base de référence (construite par `npm run build:reference`), à n'importer que côté serveur :
 * plusieurs Mo de données, inutiles dans le navigateur. Validée par tests/data/reference.test.ts.
 */
export function loadReference(): RefDatasets {
  return {
    people: people as RefPerson[],
    animals: animals as RefAnimal[],
    monuments: monuments as RefMonument[],
    fictional: fictional as RefFictional[],
    words: words as RefWord[],
    prices: prices as RefPrice[],
    records: records as RefRecord[],
    pongistes: pongistes as RefPongiste[],
  }
}
