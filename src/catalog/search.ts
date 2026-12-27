import { everyday } from './everyday'
import { CATALOG_SOURCES, type CatalogFood } from './types'
import { normalize, words as contentWords } from './words'

// Kërkimi pa internet te Lista e Vrullit (SPEC §0.3h): shqip dhe anglisht, pa diakritika, me fjalë të pjesshme.
// Logjikë pa UI. Një emër i përditshëm (`everyday.ts`, V248) sjell ushqimin e tij të parin. Çdo fjalë e kërkesës duhet
// të jetë në emër (shqip ose anglisht); rendi: të zakonshmet të parat,
// sipas radhës së tyre (pjatat shqiptare kanë radhën 100), pastaj ata që e kanë kërkesën në fillim të një fjale, pastaj emrat më të shkurtër.

export { normalize }

export interface CatalogIndex {
  foods: readonly CatalogFood[]
  /** Teksti i normalizuar i çdo rreshti: emri shqip dhe anglisht, me hapësirë në fillim që "fillimi i fjalës" të gjendet me " fjala". */
  haystack: readonly string[]
}

export function buildIndex(foods: readonly CatalogFood[]): CatalogIndex {
  return { foods, haystack: foods.map((item) => ` ${normalize(item.nameSq ? `${item.nameSq} ${item.nameEn}` : item.nameEn)}`) }
}

export interface SearchOptions {
  /** Sa rezultate maksimum (parazgjedhje 40). */
  limit?: number
  /** ID që nuk duhen (ushqimet që përdoruesi i ka tashmë te të tijat). */
  exclude?: ReadonlySet<string>
}

const SOURCE_ORDER = new Map<string, number>(CATALOG_SOURCES.map((source, index) => [source, index]))

/** Cilësia e përputhjes së një fjale: 0 fillimi i emrit, 1 fillimi i një fjale tjetër, 2 brenda një fjale; -1 pa përputhje. */
function quality(haystack: string, word: string): number {
  if (haystack.startsWith(` ${word}`)) return 0
  if (haystack.includes(` ${word}`)) return 1
  return haystack.includes(word) ? 2 : -1
}

interface Hit {
  food: CatalogFood
  score: number
  /** 1 kur një fjalë e kërkesës gjendet vetëm brenda një fjale tjetër. */
  inside: number
}

export function searchCatalog(index: CatalogIndex, query: string, options: SearchOptions = {}): CatalogFood[] {
  const words = normalize(query).split(' ').filter(Boolean)
  if (words.length === 0) return []
  const limit = options.limit ?? 40
  const hits: Hit[] = []
  for (let i = 0; i < index.foods.length; i++) {
    const text = index.haystack[i]
    let score = 0
    let inside = 0
    for (const word of words) {
      const q = quality(text, word)
      if (q < 0) {
        score = -1
        break
      }
      if (q === 2) inside = 1
      score += q
    }
    if (score < 0) continue
    const food = index.foods[i]
    if (options.exclude?.has(food.id)) continue
    hits.push({ food, score, inside })
  }
  const rank = (hit: Hit) => hit.food.commonRank ?? Number.POSITIVE_INFINITY
  hits.sort((a, b) => {
    // Një fjalë që është vetëm brenda një fjale tjetër ("ausage" te "sausage") shkon pas atyre me fillim fjale, edhe pas të zakonshmeve.
    return a.inside - b.inside || rank(a) - rank(b) || a.score - b.score || a.food.nameEn.length - b.food.nameEn.length || (SOURCE_ORDER.get(a.food.source) ?? 9) - (SOURCE_ORDER.get(b.food.source) ?? 9) || a.food.nameEn.localeCompare(b.food.nameEn)
  })
  const found = hits.map((hit) => hit.food)
  // Emri i përditshëm i Kutisë ("koka kola", "tranguj"): ushqimi i tij i pari, edhe kur emri i Listës është tjetër.
  const id = everyday(contentWords(query))?.id
  const usual = id && !options.exclude?.has(id) ? index.foods.find((food) => food.id === id) : undefined
  // Pjata që kërkimi e gjen vetë mbetet te radha e saj, pas ushqimit të thjeshtë.
  return (usual && !(usual.dish && found.includes(usual)) ? [usual, ...found.filter((food) => food !== usual)] : found).slice(0, limit)
}

// Porcioni i gatshëm ka rregullat e veta (V174); thirrësit e marrin nga këtu si më parë.
export { commonPortion } from './portion'
